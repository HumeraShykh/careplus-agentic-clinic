/**
 * Clinic knowledge base for the FAQ Agent (RAG).
 * Built from the V1 site content during FDE "Embed" (shadowing reception).
 * Fictional demo data. Each doc carries Roman-Urdu keywords so bilingual queries retrieve well.
 */
export interface KbDoc {
  id: string;
  title: string;
  text: string;
  keywords?: string;
}

export const knowledgeBase: KbDoc[] = [
  { id: "kb-hours", title: "Clinic timings", text: "Clinic hours: Monday to Thursday 9:00 AM–1:00 PM and 5:00–9:00 PM. Friday 9:00 AM–12:30 PM and 5:00–9:00 PM. Saturday 10:00 AM–2:00 PM and 5:00–8:00 PM. Sunday 10:00 AM–2:00 PM only. Live open/closed status is shown on the home page in Karachi time.", keywords: "timing timings hours open close closed waqt kab khulta band sunday itwar time" },
  { id: "kb-booking", title: "How to book", text: "Sign in to the patient portal and choose Book appointment, or ask the virtual assistant. Pick a doctor, a date and a free slot; you receive a booking ID instantly. You can also call reception during clinic hours.", keywords: "book booking appointment online slot reserve appointment lena kaise" },
  { id: "kb-cancel", title: "Cancel or reschedule", text: "Sign in to the patient portal, open My appointments, then cancel or reschedule any upcoming appointment. Please cancel at least 2 hours before so another patient can use the slot.", keywords: "cancel reschedule change appointment badalna cancel karna" },
  { id: "kb-fees", title: "Consultation fees", text: "Demo fees: General checkup PKR 2,500. Dental from PKR 2,000 (scaling PKR 4,500, filling PKR 3,500). Pediatrics PKR 2,800. Gynecology PKR 3,200. Dermatology PKR 3,000. Lab tests from PKR 800 (CBC PKR 800, fasting glucose PKR 450, lipid profile PKR 1,600). Invoices appear in the patient portal and can be paid online or at the desk. These are demo figures, not a real tariff.", keywords: "fee fees price cost charges kitne paise kharcha rupees pkr" },
  { id: "kb-services", title: "Services offered", text: "Services: general checkups, dental care, pediatrics (children's health and vaccines), gynecology (women's health), dermatology (skin) and lab tests.", keywords: "services service treatment department dental skin bachay children women lab" },
  { id: "kb-lab", title: "Lab tests and reports", text: "Lab tests are done on site. Some tests need 8–10 hours fasting (for example fasting sugar and lipid profile). Reports are usually ready the same evening and appear in the Lab reports section of the patient portal.", keywords: "lab test report blood sugar fasting khali pait report kab milegi" },
  { id: "kb-vaccines", title: "Child vaccination", text: "Pediatric vaccination follows the national EPI schedule. Bring the child's vaccination card. Pediatric clinics: Dr. Sara Malik (Tue morning, Thu evening, Sat morning) and Dr. Hina Farooq (Mon morning, Fri evening, Sun morning) — demo roster.", keywords: "vaccine vaccination teeka injection bacha child baby epi" },
  { id: "kb-location", title: "Address and parking", text: "Address: Plot 14, Block C, Demo Medical Plaza, Boat Basin, Clifton, Karachi (placeholder address). Street parking is available in front of the plaza.", keywords: "address location where kahan parking map directions jagah" },
  { id: "kb-bring", title: "What to bring", text: "Bring a photo ID (CNIC), earlier reports and a list of current medicines. For children, bring the vaccination card.", keywords: "bring documents cnic id reports medicines kya lana" },
  { id: "kb-payment", title: "Payment methods", text: "Pay at the desk by cash, debit/credit card, or mobile wallet (JazzCash/Easypaisa) — demo policy.", keywords: "payment pay card cash jazzcash easypaisa online payment" },
  { id: "kb-languages", title: "Languages", text: "Doctors and reception speak Urdu and English. The virtual assistant replies in English and can also understand messages written in Urdu.", keywords: "language urdu english roman zaban" },
  { id: "kb-emergency", title: "Emergencies", text: "CarePlus is an outpatient clinic, not an emergency room. For chest pain, breathing trouble, heavy bleeding, fainting or stroke signs call Rescue 1122 or Edhi 115 immediately, or go to the nearest ER.", keywords: "emergency urgent ambulance 1122 115 er hospital" },
  { id: "kb-privacy", title: "Privacy", text: "The virtual assistant masks phone numbers, CNIC and email in its logs. It never diagnoses or prescribes; a doctor makes every clinical decision.", keywords: "privacy data safe personal information mehfooz" },
  { id: "kb-dental", title: "Dental care", text: "Dental services include check-ups, scaling and polishing, fillings, root canal consultation and children's dentistry. Dentist Dr. Hassan Qureshi: Mon and Wed evenings, Fri morning, Sat evening (demo roster).", keywords: "dental teeth daant dentist tooth pain scaling filling" },
  { id: "kb-skin", title: "Dermatology", text: "Dermatology covers acne, eczema, hair fall and skin allergies. Dermatologist Dr. Omar Siddiqui: Tue and Fri evenings, Sat morning (demo roster).", keywords: "skin acne pimples hair fall dermatology jild baal" },
  { id: "kb-reports-online", title: "Online reports", text: "Lab report status is available in the patient portal, or ask the virtual assistant with your report ID (for example LAB-1001).", keywords: "report online status whatsapp ticket" },
  { id: "kb-packages", title: "Lab test packages", text: "Demo lab packages: Basic Health Package PKR 2,500 (CBC, fasting glucose, urine routine). Diabetes Package PKR 3,200 (fasting glucose, HbA1c, lipid profile). Heart Check Package PKR 4,800 (lipid profile, ECG, CBC, fasting glucose). Women's Wellness PKR 5,500 (CBC, thyroid TSH, vitamin D, iron). Prices are demo figures.", keywords: "package packages lab test price heart diabetes women wellness thyroid vitamin hba1c ecg" },
];

/** Structured lab packages used by the Billing Agent (demo prices). */
export const labPackages = [
  { name: "Basic Health Package", amount: "PKR 2,500", tests: ["CBC", "Fasting glucose", "Urine routine"], keywords: ["basic", "health package", "general package"] },
  { name: "Diabetes Package", amount: "PKR 3,200", tests: ["Fasting glucose", "HbA1c", "Lipid profile"], keywords: ["diabetes", "sugar", "hba1c"] },
  { name: "Heart Check Package", amount: "PKR 4,800", tests: ["Lipid profile", "ECG", "CBC", "Fasting glucose"], keywords: ["heart", "dil", "ecg", "cardiac"] },
  { name: "Women's Wellness Package", amount: "PKR 5,500", tests: ["CBC", "Thyroid (TSH)", "Vitamin D", "Iron"], keywords: ["women", "wellness", "thyroid", "vitamin"] },
];
