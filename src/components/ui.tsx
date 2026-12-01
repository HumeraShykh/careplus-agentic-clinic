/** CarePlus design system: one consistent set of primitives used across every page. */
import { AnimatePresence, motion, type HTMLMotionProps } from "framer-motion";
import { Check, CheckCircle2, Inbox, Info, Loader2, Moon, Sun, X, XCircle } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { useTheme } from "../lib/theme.ts";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ── Button ── */
type Variant = "primary" | "secondary" | "ghost" | "danger" | "soft";
const VARIANT: Record<Variant, string> = {
  primary: "bg-brand text-white hover:bg-brand-strong shadow-sm dark:text-[#04201d]",
  secondary: "bg-surface text-ink border border-line hover:border-brand/50 hover:bg-surface-2",
  ghost: "text-muted hover:text-ink hover:bg-surface-2",
  danger: "bg-danger-soft text-danger hover:brightness-95 border border-danger/20",
  soft: "bg-brand-soft text-brand-strong hover:brightness-[0.97]",
};
export function Button({ variant = "primary", size = "md", loading, className, children, disabled, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg"; loading?: boolean }) {
  return (
    <button
      {...p}
      disabled={disabled || loading}
      className={cx(
        "hit inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-medium whitespace-nowrap transition-colors duration-150 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer",
        size === "sm" ? "h-9 px-3 text-sm" : size === "lg" ? "h-12 px-6 text-base" : "h-11 px-4 text-sm",
        VARIANT[variant],
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

/* ── Card ── */
export function Card({ className, children, hover, ...p }: HTMLMotionProps<"div"> & { hover?: boolean }) {
  return (
    <motion.div
      {...p}
      whileHover={hover ? { y: -2, transition: { duration: 0.2 } } : undefined}
      className={cx("rounded-2xl border border-line bg-surface shadow-card", hover && "transition-shadow hover:shadow-lg", className)}
    >
      {children}
    </motion.div>
  );
}

/* staggered entrance helpers */
export const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.04 } } };
export const rise = { hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const } } };
export function Stagger({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className={className}>
      {children}
    </motion.div>
  );
}
export function Rise({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div variants={rise} className={className}>
      {children}
    </motion.div>
  );
}

/* ── Badge ── */
type Tone = "neutral" | "brand" | "ok" | "warn" | "danger" | "accent";
const TONE: Record<Tone, string> = {
  neutral: "bg-surface-2 text-muted border-line",
  brand: "bg-brand-soft text-brand-strong border-brand/20",
  ok: "bg-ok-soft text-ok border-ok/20",
  warn: "bg-warn-soft text-warn border-warn/20",
  danger: "bg-danger-soft text-danger border-danger/20",
  accent: "bg-accent-soft text-accent border-accent/20",
};
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", TONE[tone], className)}>{children}</span>;
}
export const statusTone = (s: string): Tone =>
  ({ booked: "brand", completed: "ok", cancelled: "neutral", paid: "ok", unpaid: "warn", Ready: "ok", Processing: "warn", "Sample collected": "accent", pending: "warn", urgent: "danger", open: "warn", answered: "neutral", resolved: "ok", approved_clinic: "ok", sent_er: "danger", escalate: "danger", medium: "warn", low: "neutral" } as Record<string, Tone>)[s] ?? "neutral";
export const statusLabel = (s: string) => ({ approved_clinic: "Clinic visit approved", sent_er: "Sent to ER", escalate: "Urgent", medium: "See soon", low: "Routine" } as Record<string, string>)[s] ?? s.charAt(0).toUpperCase() + s.slice(1);

/* ── Form controls ── */
const field = "w-full rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-muted/70 transition focus:border-brand focus:ring-4 focus:ring-brand/10 outline-none";
export function Label({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-ink">{children}</label>;
}
export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(field, "h-11", p.className)} />;
}
export function Textarea(p: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cx(field, "py-2.5 min-h-24", p.className)} />;
}
export function Select({ children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cx(field, "h-11 pr-8", p.className)}>{children}</select>;
}
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={cx("hit relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer", checked ? "bg-brand" : "bg-line")}>
      <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className={cx("absolute top-0.5 size-5 rounded-full bg-white shadow", checked ? "right-0.5" : "left-0.5")} />
    </button>
  );
}

/* ── Feedback ── */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton rounded-xl", className)} />;
}
export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-16" />)}
    </div>
  );
}
export function Empty({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
      <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand">{icon ?? <Inbox className="size-6" />}</div>
      <p className="font-display font-semibold">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export function ErrorNote({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">{children}</div>;
}

/* ── Layout bits ── */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight md:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
export function StatCard({ label, value, icon, hint, tone = "brand" }: { label: string; value: ReactNode; icon: ReactNode; hint?: string; tone?: "brand" | "accent" | "warn" | "danger" | "ok" }) {
  const bg = { brand: "bg-brand-soft text-brand", accent: "bg-accent-soft text-accent", warn: "bg-warn-soft text-warn", danger: "bg-danger-soft text-danger", ok: "bg-ok-soft text-ok" }[tone];
  return (
    <Card variants={rise} hover className="p-5">
      <div className="flex items-start justify-between">
        <p className="text-sm text-muted">{label}</p>
        <span className={cx("grid size-9 place-items-center rounded-xl", bg)}>{icon}</span>
      </div>
      <p className="mt-2 truncate font-display text-3xl font-bold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </Card>
  );
}
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: NoInfer<T>; label: string; count?: number }[]; value: T; onChange: (v: NoInfer<T>) => void }) {
  return (
    <div className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-line bg-surface-2 p-1" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)} className={cx("hit relative min-h-9 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer", value === t.id ? "text-ink" : "text-muted hover:text-ink")}>
          {value === t.id && <motion.span layoutId={`tab-${tabs.map((x) => x.id).join("")}`} className="absolute inset-0 rounded-lg bg-surface shadow-sm" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
          <span className="relative">{t.label}{t.count !== undefined && <span className="ml-1.5 text-xs text-muted">{t.count}</span>}</span>
        </button>
      ))}
    </div>
  );
}

/* ── Modal ── */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    if (open) window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[#0b1417]/50 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className={cx("relative max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-2xl scroll-thin", wide ? "max-w-3xl" : "max-w-lg")}
          >
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="text-lg font-bold">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="hit rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink cursor-pointer"><X className="size-5" /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ── Toasts ── */
type ToastT = { id: number; tone: "ok" | "error" | "info"; text: string };
const ToastCtx = createContext<(text: string, tone?: ToastT["tone"]) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastT[]>([]);
  const push = useCallback((text: string, tone: ToastT["tone"] = "ok") => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, tone, text }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-5 left-1/2 z-[60] flex w-full max-w-sm -translate-x-1/2 flex-col gap-2 px-4" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: 20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className="pointer-events-auto flex items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm shadow-xl">
              {t.tone === "ok" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" /> : t.tone === "error" ? <XCircle className="mt-0.5 size-4 shrink-0 text-danger" /> : <Info className="mt-0.5 size-4 shrink-0 text-accent" />}
              <span>{t.text}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export function ThemeToggle() {
  const { dark, toggle } = useTheme();
  return (
    <button onClick={toggle} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} className="hit grid size-10 place-items-center rounded-xl text-muted transition hover:bg-surface-2 hover:text-ink cursor-pointer">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={dark ? "d" : "l"} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.2 }}>
          {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

export function Avatar({ src, name, size = 40 }: { src?: string; name: string; size?: number }) {
  const initials = name.replace(/^Dr\.?\s*/, "").split(" ").map((x) => x[0]).slice(0, 2).join("");
  return src ? (
    <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover ring-2 ring-surface" style={{ width: size, height: size }} />
  ) : (
    <span className="grid shrink-0 place-items-center rounded-full bg-brand-soft font-semibold text-brand-strong" style={{ width: size, height: size, fontSize: size / 2.8 }}>{initials}</span>
  );
}

/* ── Stepper (multi-step flows) ── */
export function Stepper({ steps, current, onStep }: { steps: { label: string; hint?: string; done: boolean }[]; current: number; onStep?: (i: number) => void }) {
  const done = steps.filter((s) => s.done).length;
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-card md:p-5">
      <div className="mb-3 flex items-center justify-between text-xs font-medium text-muted"><span>Step {Math.min(current + 1, steps.length)} of {steps.length}</span><span>{Math.round((done / steps.length) * 100)}% complete</span></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}>
        <motion.div className="h-full rounded-full bg-brand" initial={false} animate={{ width: `${(done / steps.length) * 100}%` }} transition={{ duration: 0.3, ease: "easeOut" }} />
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-3">
        {steps.map((s, i) => {
          const active = i === current;
          return (
            <li key={s.label}>
              <button type="button" disabled={!onStep} onClick={() => onStep?.(i)} className={cx("flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors", onStep && "cursor-pointer hover:bg-surface-2", active && "bg-brand-soft/60")}>
                <span className={cx("grid size-8 shrink-0 place-items-center rounded-full border text-sm font-semibold transition-colors", s.done ? "border-brand bg-brand text-white dark:text-[#04201d]" : active ? "border-brand text-brand" : "border-line text-muted")}>
                  {s.done ? <Check className="size-4" /> : i + 1}
                </span>
                <span className="min-w-0"><span className={cx("block truncate text-sm font-semibold", !active && !s.done && "text-muted")}>{s.label}</span>{s.hint && <span className="block truncate text-xs text-muted">{s.hint}</span>}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ── Section heading inside a page ── */
export function SectionTitle({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0"><h2 className="text-lg font-bold">{title}</h2>{subtitle && <p className="text-sm text-muted">{subtitle}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
