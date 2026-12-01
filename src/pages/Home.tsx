import { motion } from "framer-motion";
import { Baby, CalendarCheck, CheckCircle2, ChevronDown, Clock, FlaskConical, HeartPulse, type LucideIcon, MapPin, MessageSquareText, Phone, ShieldCheck, Smile, Sparkles, Star, Stethoscope, UserRound } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { scrollToId } from "../components/Layout.tsx";
import { Avatar, Badge, Button, Card, cx, Input, Label, rise, Select, Skeleton, Stagger, Textarea, useToast } from "../components/ui.tsx";
import { about, bookingSteps, clinic, contactSubjects, faqs, hours, services, testimonials } from "../data/clinic.ts";
import { aboutPhoto, doctorPortraits, heroPhoto, servicePhotos } from "../data/photos.ts";
import { api } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import { useApi } from "../lib/live.tsx";
import type { DoctorT } from "../lib/types.ts";
import { karachiNow, prettyDate, prettyTime, toMin } from "../shared/time.ts";
import type { AvatarId, ServiceIconName } from "../types/clinic.ts";

const ICONS: Record<ServiceIconName, LucideIcon> = { stethoscope: Stethoscope, dental: Smile, pediatrics: Baby, gynecology: UserRound, lab: FlaskConical, dermatology: Sparkles };

function openNow() {
  const n = karachiNow();
  const today = hours.find((h) => h.key === n.dayKey);
  return Boolean(today?.ranges.some((r) => n.minutes >= toMin(r.open) && n.minutes < toMin(r.close)));
}

const Section = ({ id, eyebrow, title, sub, children, className }: { id: string; eyebrow: string; title: string; sub?: string; children: React.ReactNode; className?: string }) => (
  <section id={id} className={cx("scroll-mt-20 py-20", className)}>
    <div className="mx-auto max-w-6xl px-4 md:px-6">
      <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.45 }} className="mb-10 max-w-2xl">
        <p className="text-sm font-semibold text-brand">{eyebrow}</p>
        <h2 className="mt-2 text-3xl font-bold md:text-4xl">{title}</h2>
        {sub && <p className="mt-3 text-muted">{sub}</p>}
      </motion.div>
      {children}
    </div>
  </section>
);
const inView = { initial: "hidden", whileInView: "show", viewport: { once: true, margin: "-60px" }, variants: { hidden: {}, show: { transition: { staggerChildren: 0.07 } } } } as const;

export default function HomePage() {
  const nav = useNavigate();
  const { user } = useAuth();
  const open = openNow();
  const book = () => nav(user?.role === "patient" ? "/patient/book" : "/login?next=/patient/book");
  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(60%_60%_at_80%_0%,var(--brand-soft),transparent_70%)]" />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 md:grid-cols-[1.1fr_1fr] md:px-6 md:py-20">
          <Stagger>
            <motion.div variants={rise}><Badge tone={open ? "ok" : "neutral"}><span className={cx("size-1.5 rounded-full", open ? "bg-ok" : "bg-muted")} />{open ? "Open now" : "Closed now"} · Clifton, Karachi</Badge></motion.div>
            <motion.h1 variants={rise} className="mt-5 text-4xl leading-[1.1] font-extrabold md:text-[54px]">Thoughtful care for every member of your family.</motion.h1>
            <motion.p variants={rise} className="mt-5 max-w-xl text-lg text-muted">
              Experienced doctors in general medicine, dentistry, pediatrics, women's health and dermatology, with an on-site laboratory. Book a same-week appointment online and manage your visits, reports and invoices in one secure portal.
            </motion.p>
            <motion.div variants={rise} className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" onClick={book}><CalendarCheck className="size-5" />Book an appointment</Button>
              <Button size="lg" variant="secondary" onClick={() => scrollToId("doctors")}>Meet our doctors</Button>
            </motion.div>
            <motion.div variants={rise} className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
              <span className="flex items-center gap-2"><ShieldCheck className="size-4 text-brand" />Secure patient portal</span>
              <span className="flex items-center gap-2"><Clock className="size-4 text-brand" />Real-time availability</span>
              <span className="flex items-center gap-2"><MessageSquareText className="size-4 text-brand" />24/7 virtual assistant</span>
            </motion.div>
          </Stagger>
          <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="relative">
            <img src={heroPhoto.src} alt={heroPhoto.alt} className="aspect-[4/5] w-full rounded-[28px] object-cover shadow-2xl md:aspect-[4/4.6]" />
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="absolute -bottom-5 -left-5 hidden rounded-2xl border border-line bg-surface p-4 shadow-xl sm:block">
              <p className="text-xs text-muted">Patient satisfaction</p>
              <p className="flex items-center gap-1 font-display text-2xl font-bold">4.9 <Star className="size-5 fill-warn text-warn" /></p>
              <p className="text-xs text-muted">from 1,200+ reviews</p>
            </motion.div>
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }} className="absolute -top-4 -right-3 hidden rounded-2xl border border-line bg-surface px-4 py-3 shadow-xl sm:flex sm:items-center sm:gap-3">
              <span className="grid size-9 place-items-center rounded-xl bg-ok-soft text-ok"><CheckCircle2 className="size-5" /></span>
              <div><p className="text-sm font-semibold">Instant confirmation</p><p className="text-xs text-muted">Your booking ID in seconds</p></div>
            </motion.div>
          </motion.div>
        </div>
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-4 px-4 pb-6 md:grid-cols-4 md:px-6">
          {[["18+", "Years in Clifton"], ["8", "Specialist doctors"], ["42k", "Visits each year"], ["Same day", "Lab reports"]].map(([v, l]) => (
            <div key={l} className="rounded-2xl border border-line bg-surface p-4 text-center"><p className="font-display text-2xl font-bold text-brand">{v}</p><p className="text-xs text-muted">{l}</p></div>
          ))}
        </div>
      </section>

      {/* SERVICES */}
      <Section id="services" eyebrow="Services" title="Comprehensive outpatient care" sub="Every service has transparent, published fees and a clear plan you take home.">
        <motion.div {...inView} className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((s) => {
            const Icon = ICONS[s.icon];
            return (
              <Card key={s.id} variants={rise} hover className="overflow-hidden">
                <div className="aspect-[16/9] overflow-hidden"><img src={servicePhotos[s.id]?.src} alt={servicePhotos[s.id]?.alt ?? ""} loading="lazy" className="size-full object-cover transition duration-500 hover:scale-105" /></div>
                <div className="p-5">
                  <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><Icon className="size-5" /></span><h3 className="text-lg font-bold">{s.name}</h3></div>
                  <p className="mt-3 text-sm text-muted">{s.summary}</p>
                  <div className="mt-4 flex items-center justify-between text-sm"><span className="font-semibold">{s.feeLabel}</span><span className="text-muted">{s.duration}</span></div>
                </div>
              </Card>
            );
          })}
        </motion.div>
      </Section>

      <DoctorsSection onBook={book} />

      {/* HOW IT WORKS */}
      <Section id="how" eyebrow="How it works" title="Booking in three simple steps" className="bg-surface">
        <motion.div {...inView} className="grid gap-5 md:grid-cols-3">
          {bookingSteps.map((s, i) => (
            <Card key={s.title} variants={rise} className="p-6">
              <span className="grid size-10 place-items-center rounded-full bg-brand font-display font-bold text-white dark:text-[#04201d]">{i + 1}</span>
              <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
              <p className="mt-2 text-sm text-muted">{s.body}</p>
            </Card>
          ))}
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="mt-8 grid items-center gap-6 rounded-3xl border border-line bg-bg p-6 md:grid-cols-[auto_1fr_auto] md:p-8">
          <span className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand"><MessageSquareText className="size-7" /></span>
          <div>
            <h3 className="text-xl font-bold">Questions outside clinic hours?</h3>
            <p className="mt-1 text-sm text-muted">Our virtual assistant can help you find the right doctor, book or change an appointment, and answer questions about fees and timings — day or night. Urgent symptoms are flagged to our duty doctor straight away, and a member of our team is always available on request.</p>
          </div>
          <Button variant="secondary" onClick={() => window.dispatchEvent(new Event("cp:open-assistant"))}>Ask the assistant</Button>
        </motion.div>
      </Section>

      {/* ABOUT + HOURS */}
      <Section id="about" eyebrow={about.eyebrow} title={about.title}>
        <div className="grid gap-10 md:grid-cols-2">
          <motion.img initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} src={aboutPhoto.src} alt={aboutPhoto.alt} loading="lazy" className="aspect-[4/3] w-full rounded-3xl object-cover" />
          <div>
            {about.paragraphs.map((p) => <p key={p} className="mb-4 text-muted">{p}</p>)}
            <p className="mt-2 font-semibold">{about.missionTitle}</p>
            <p className="mt-1 text-muted">{about.mission}</p>
            <Card className="mt-6 p-5">
              <p className="mb-3 flex items-center gap-2 font-semibold"><Clock className="size-4 text-brand" />Clinic hours</p>
              <dl className="grid gap-1.5 text-sm">
                {hours.map((h) => (
                  <div key={h.key} className={cx("flex justify-between", h.key === karachiNow().dayKey && "font-semibold text-brand")}>
                    <dt>{h.label}</dt><dd>{h.ranges.map((r) => `${prettyTime(r.open)} – ${prettyTime(r.close)}`).join(", ")}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </div>
        </div>
      </Section>

      {/* TESTIMONIALS */}
      <Section id="stories" eyebrow="Patient stories" title="Trusted by families across Karachi" className="bg-surface">
        <motion.div {...inView} className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {testimonials.map((t) => (
            <Card key={t.id} variants={rise} className="flex flex-col p-5">
              <div className="flex gap-0.5">{Array.from({ length: 5 }, (_, i) => <Star key={i} className={cx("size-4", i < t.rating ? "fill-warn text-warn" : "text-line")} />)}</div>
              <p className="mt-3 flex-1 text-sm">“{t.quote}”</p>
              <p className="mt-4 text-sm font-semibold">{t.name}</p><p className="text-xs text-muted">{t.context}</p>
            </Card>
          ))}
        </motion.div>
      </Section>

      <FaqSection />
      <ContactSection />
    </>
  );
}

function DoctorsSection({ onBook }: { onBook: () => void }) {
  const { data, loading } = useApi<DoctorT[]>("/doctors", ["doctors", "appointments", "availability"]);
  return (
    <Section id="doctors" eyebrow="Our doctors" title="Experienced, caring specialists" sub="Availability updates in real time as appointments are booked.">
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-64" />)}</div>
      ) : (
        <motion.div {...inView} className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {(data ?? []).map((d) => (
            <Card key={d.id} variants={rise} hover className="flex flex-col p-5">
              <Avatar src={doctorPortraits[d.avatar as AvatarId]?.src} name={d.name} size={72} />
              <h3 className="mt-4 font-bold">{d.name}</h3>
              <p className="text-sm text-brand">{d.specialty}</p>
              <p className="mt-1 text-xs text-muted">{d.credentials} · {d.years} years</p>
              <p className="mt-3 line-clamp-3 flex-1 text-sm text-muted">{d.bio}</p>
              <div className="mt-4 rounded-xl bg-surface-2 px-3 py-2 text-xs">
                {d.nextAvailable ? <>Next available: <b>{prettyDate(d.nextAvailable.date)}, {prettyTime(d.nextAvailable.time)}</b></> : "Fully booked for two weeks"}
              </div>
              <Button size="sm" variant="soft" className="mt-3" onClick={onBook}>Book with {d.name.split(" ")[1]}</Button>
            </Card>
          ))}
        </motion.div>
      )}
    </Section>
  );
}

function FaqSection() {
  const [open, setOpen] = useState<string | null>(faqs[0].id);
  return (
    <Section id="faq" eyebrow="FAQ" title="Frequently asked questions">
      <div className="mx-auto max-w-3xl divide-y divide-line rounded-2xl border border-line bg-surface">
        {faqs.map((f) => (
          <div key={f.id}>
            <button onClick={() => setOpen(open === f.id ? null : f.id)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium cursor-pointer" aria-expanded={open === f.id}>
              {f.question}<ChevronDown className={cx("size-5 shrink-0 text-muted transition-transform", open === f.id && "rotate-180")} />
            </button>
            <motion.div initial={false} animate={{ height: open === f.id ? "auto" : 0, opacity: open === f.id ? 1 : 0 }} className="overflow-hidden">
              <p className="px-5 pb-4 text-sm text-muted">{f.answer}</p>
            </motion.div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function ContactSection() {
  const toast = useToast();
  const [form, setForm] = useState({ name: "", phone: "", subject: contactSubjects[0].value, message: "" });
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ ticketId: string }>("/contact", { body: form });
      toast(`Thank you. Your message was received (reference ${r.ticketId}). Our team will contact you shortly.`);
      setForm({ ...form, message: "" });
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section id="contact" eyebrow="Contact" title="We're here to help" className="bg-surface">
      <div className="grid gap-8 md:grid-cols-[1fr_1.3fr]">
        <div className="space-y-4">
          {[
            [MapPin, "Address", clinic.addressLines.join(", ")],
            [Phone, "Reception", clinic.phoneDisplay],
            [HeartPulse, "Emergency", "Rescue 1122 · Edhi 115"],
          ].map(([Icon, t, v]) => {
            const I = Icon as LucideIcon;
            return (
              <Card key={t as string} className="flex items-start gap-4 p-5">
                <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><I className="size-5" /></span>
                <div><p className="font-semibold">{t as string}</p><p className="text-sm text-muted">{v as string}</p></div>
              </Card>
            );
          })}
        </div>
        <Card className="p-6">
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <div><Label htmlFor="c-name">Full name</Label><Input id="c-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><Label htmlFor="c-phone">Phone</Label><Input id="c-phone" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="0300 1234567" /></div>
            <div className="sm:col-span-2"><Label htmlFor="c-sub">Subject</Label><Select id="c-sub" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}>{contactSubjects.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</Select></div>
            <div className="sm:col-span-2"><Label htmlFor="c-msg">Message</Label><Textarea id="c-msg" required minLength={5} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></div>
            <div className="sm:col-span-2"><Button type="submit" loading={busy} className="w-full sm:w-auto">Send message</Button></div>
          </form>
        </Card>
      </div>
    </Section>
  );
}
