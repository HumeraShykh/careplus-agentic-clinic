export type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface TimeRange {
  open: string;
  close: string;
}

export interface DayHours {
  key: DayKey;
  label: string;
  shortLabel: string;
  ranges: TimeRange[];
}

export interface ServiceFee {
  item: string;
  amount: string;
}

export type ServiceIconName =
  | "stethoscope"
  | "dental"
  | "pediatrics"
  | "gynecology"
  | "lab"
  | "dermatology";

export type ServiceTint = "brand" | "sea" | "accent";

export interface Service {
  id: string;
  name: string;
  summary: string;
  feeLabel: string;
  duration: string;
  icon: ServiceIconName;
  tint: ServiceTint;
  includes: string[];
  prepare: string[];
  fees: ServiceFee[];
}

export type AvatarId =
  | "ayesha"
  | "hassan"
  | "sara"
  | "fatima"
  | "omar"
  | "zainab"
  | "bilal"
  | "hina";

export interface DoctorShift {
  day: DayKey;
  ranges: TimeRange[];
}

export interface Doctor {
  id: string;
  name: string;
  specialty: string;
  serviceId: string;
  credentials: string;
  years: number;
  languages: string[];
  bio: string;
  focus: string[];
  shifts: DoctorShift[];
  avatar: AvatarId;
}

export interface Testimonial {
  id: string;
  quote: string;
  name: string;
  context: string;
  rating: number;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface NavLink {
  id: string;
  label: string;
}

export interface Stat {
  id: string;
  value: number;
  label: string;
}

export interface BookingStep {
  title: string;
  body: string;
}

export interface ContactSubject {
  value: string;
  label: string;
}

export type SocialId = "facebook" | "instagram" | "linkedin";

export interface SocialLink {
  id: SocialId;
  label: string;
  href: string;
}
