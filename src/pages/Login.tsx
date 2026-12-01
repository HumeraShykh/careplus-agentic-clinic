import { motion } from "framer-motion";
import { ArrowLeft, Shield, Stethoscope, UserRound } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Logo } from "../components/Layout.tsx";
import { Button, Card, cx, ErrorNote, Input, Label, Tabs, ThemeToggle } from "../components/ui.tsx";
import { heroPhoto } from "../data/photos.ts";
import { homeFor, useAuth } from "../lib/auth.tsx";

const DEMO = [
  { role: "patient", label: "Patient", icon: UserRound, email: "patient@careplus.demo", password: "Patient@123", who: "Sana Ahmed" },
  { role: "doctor", label: "Doctor", icon: Stethoscope, email: "doctor@careplus.demo", password: "Doctor@123", who: "Dr. Ayesha Rahman" },
  { role: "admin", label: "Admin", icon: Shield, email: "admin@careplus.demo", password: "Admin@123", who: "Clinic Administrator" },
] as const;

export default function LoginPage() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { login, register } = useAuth();
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const pre = DEMO.find((d) => d.role === params.get("role"));
  const [email, setEmail] = useState(pre?.email ?? "");
  const [password, setPassword] = useState(pre?.password ?? "");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const done = (role: "patient" | "doctor" | "admin") => {
    const next = params.get("next");
    nav(next && next.startsWith(`/${role}`) ? next : homeFor(role), { replace: true });
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const u = mode === "signin" ? await login(email, password) : await register({ name, email, password, phone });
      done(u.role);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const quick = async (d: (typeof DEMO)[number]) => {
    setMode("signin");
    setEmail(d.email);
    setPassword(d.password);
    setBusy(true);
    setError(null);
    try {
      done((await login(d.email, d.password)).role);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col px-4 py-6 sm:px-6 md:px-12">
        <div className="flex items-center justify-between"><Logo /><ThemeToggle /></div>
        <div className="mx-auto flex w-full min-w-0 max-w-md flex-1 flex-col justify-center py-10">
          <Link to="/" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" />Back to website</Link>
          <h1 className="text-3xl font-bold">{mode === "signin" ? "Welcome back" : "Create your patient account"}</h1>
          <p className="mt-2 text-sm text-muted">{mode === "signin" ? "Sign in to the CarePlus patient portal, doctor workspace or administration console." : "Book appointments, view reports and pay invoices online."}</p>
          <div className="mt-6"><Tabs tabs={[{ id: "signin", label: "Sign in" }, { id: "register", label: "Create account" }]} value={mode} onChange={(m) => { setMode(m); setError(null); }} /></div>
          <form onSubmit={submit} className="mt-6 space-y-4">
            {mode === "register" && (
              <>
                <div><Label htmlFor="name">Full name</Label><Input id="name" required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
                <div><Label htmlFor="phone">Mobile number</Label><Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0300 1234567" autoComplete="tel" /></div>
              </>
            )}
            <div><Label htmlFor="email">Email</Label><Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
            <div><Label htmlFor="password">Password</Label><Input id="password" type="password" required minLength={mode === "register" ? 8 : 1} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} /></div>
            {error && <ErrorNote>{error}</ErrorNote>}
            <Button type="submit" size="lg" className="w-full" loading={busy}>{mode === "signin" ? "Sign in" : "Create account"}</Button>
          </form>

          <div className="mt-8">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">Demo accounts</p>
            <div className="grid min-w-0 grid-cols-1 gap-2">
              {DEMO.map((d) => (
                <Card key={d.role} hover className={cx("flex min-w-0 items-center gap-3 p-3", pre?.role === d.role && "border-brand")}>
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><d.icon className="size-5" /></span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-semibold">{d.label} <span className="font-normal text-muted">· {d.who}</span></p>
                    <p className="truncate font-mono text-xs text-muted">{d.email} / {d.password}</p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => quick(d)} disabled={busy}>Use</Button>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="relative hidden lg:block">
        <img src={heroPhoto.src} alt="" className="absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#06302c]/90 via-[#06302c]/30 to-transparent" />
        <div className="absolute right-10 bottom-10 left-10 text-white">
          <p className="font-display text-3xl font-bold leading-tight">One connected clinic — for patients, doctors and staff.</p>
          <p className="mt-3 max-w-md text-white/80">A booking made by a patient appears on the doctor's schedule the moment it is confirmed.</p>
        </div>
      </div>
    </motion.div>
  );
}
