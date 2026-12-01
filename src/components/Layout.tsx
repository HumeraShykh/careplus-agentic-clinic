/** Public site chrome + role dashboard shell (sidebar, top bar, live indicator). */
import { AnimatePresence, motion } from "framer-motion";
import { HeartPulse, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { clinic } from "../data/clinic.ts";
import { homeFor, useAuth } from "../lib/auth.tsx";
import { useLive } from "../lib/live.tsx";
import { Avatar, Button, cx, ThemeToggle } from "./ui.tsx";
import { ErrorBoundary } from "./ErrorBoundary.tsx";

export function Logo({ to = "/" }: { to?: string }) {
  return (
    <Link to={to} className="flex min-h-11 min-w-0 items-center gap-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand text-white dark:text-[#04201d]"><HeartPulse className="size-5" /></span>
      <span className="min-w-0 leading-tight">
        <span className="block truncate font-display text-[15px] font-bold">{clinic.name.split(" ")[0]}</span>
        <span className="block truncate text-[11px] text-muted">{clinic.name.split(" ").slice(1).join(" ") || "Clinic"} · {clinic.neighborhood}</span>
      </span>
    </Link>
  );
}

export const scrollToId = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
const SECTIONS = [
  { id: "services", label: "Services" },
  { id: "doctors", label: "Doctors" },
  { id: "how", label: "How it works" },
  { id: "faq", label: "FAQ" },
  { id: "contact", label: "Contact" },
];

export function PublicHeader() {
  const { user } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const go = (id: string) => {
    setOpen(false);
    if (loc.pathname !== "/") {
      nav("/");
      setTimeout(() => scrollToId(id), 350);
    } else scrollToId(id);
  };
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:px-6">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex">
          {SECTIONS.map((s) => <button key={s.id} onClick={() => go(s.id)} className="min-h-11 rounded-lg px-3 py-2 text-sm text-muted transition hover:text-ink cursor-pointer">{s.label}</button>)}
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <Button size="sm" onClick={() => nav(homeFor(user.role))}>My dashboard</Button>
          ) : (
            <>
              <Button size="sm" variant="ghost" className="hidden sm:inline-flex" onClick={() => nav("/login")}>Sign in</Button>
              <Button size="sm" onClick={() => nav("/login?next=/patient/book")}><span className="sm:hidden">Book</span><span className="hidden sm:inline">Book appointment</span></Button>
            </>
          )}
          <button className="hit grid size-10 place-items-center rounded-lg md:hidden cursor-pointer" aria-label="Menu" onClick={() => setOpen((o) => !o)}>{open ? <X className="size-5" /> : <Menu className="size-5" />}</button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden border-t border-line md:hidden">
            <div className="flex flex-col p-2">
              {SECTIONS.map((s) => <button key={s.id} onClick={() => go(s.id)} className="rounded-lg px-3 py-2.5 text-left text-sm hover:bg-surface-2 cursor-pointer">{s.label}</button>)}
              {!user && <Link to="/login" className="rounded-lg px-3 py-2.5 text-sm hover:bg-surface-2">Sign in</Link>}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-4 md:px-6">
        <div className="md:col-span-2">
          <Logo />
          <p className="mt-3 max-w-sm text-sm text-muted">{clinic.lede}</p>
          <p className="mt-4 text-xs text-muted">CarePlus is a fictional clinic created for a course project. Names, numbers, fees and the address are placeholders.</p>
        </div>
        <div className="text-sm">
          <p className="mb-3 font-semibold">Visit</p>
          <p className="text-muted">{clinic.addressLines.join(", ")}</p>
          <p className="mt-2 text-muted">Reception: <a href={`tel:${clinic.phoneTel}`} className="hover:text-brand">{clinic.phoneDisplay}</a></p>
          <p className="text-muted">Email: <a href={`mailto:${clinic.email}`} className="hover:text-brand">{clinic.email}</a></p>
        </div>
        <div className="text-sm">
          <p className="mb-3 font-semibold">Portal</p>
          <ul className="space-y-2 text-muted">
            <li><Link to="/login" className="hover:text-brand">Patient sign in</Link></li>
            <li><Link to="/login?role=doctor" className="hover:text-brand">Doctor workspace</Link></li>
            <li><Link to="/login?role=admin" className="hover:text-brand">Clinic administration</Link></li>
            <li><Link to="/fde" className="hover:text-brand">How we built it</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line py-4 text-center text-xs text-muted">© {new Date().getFullYear()} {clinic.name} · Emergency: Rescue 1122 · Edhi 115</div>
    </footer>
  );
}

export interface NavItem { to: string; label: string; icon: LucideIcon; badge?: number; end?: boolean; group?: string }

const COLLAPSE_KEY = "careplus.sidebar";
/** Sidebar is a full panel ≥1280px, an icon rail from 768px (user can expand/collapse), and a drawer below 768px. */
function useSidebar() {
  const wide = () => window.matchMedia("(min-width: 1280px)").matches;
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    const saved = localStorage.getItem(COLLAPSE_KEY);
    return saved ? saved === "1" : !wide();
  });
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1280px)");
    const on = () => { if (!localStorage.getItem(COLLAPSE_KEY)) setCollapsed(!mq.matches); };
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const toggle = () => setCollapsed((c) => { localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1"); return !c; });
  return { collapsed, toggle };
}

function SideNav({ nav, title, rail, onNavigate }: { nav: NavItem[]; title: string; rail: boolean; onNavigate?: () => void }) {
  let lastGroup: string | undefined;
  return (
    <nav className="scroll-thin flex-1 space-y-0.5 overflow-y-auto px-3 py-4" aria-label={title}>
      {!rail && <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{title}</p>}
      {nav.map((n) => {
        const heading = n.group && n.group !== lastGroup ? n.group : null;
        lastGroup = n.group ?? lastGroup;
        return (
          <div key={n.to}>
            {heading && (rail ? <div className="mx-3 my-3 border-t border-line" /> : <p className="px-3 pt-5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{heading}</p>)}
            <NavLink to={n.to} end={n.end} onClick={onNavigate} title={rail ? n.label : undefined}
              className={({ isActive }) => cx("relative flex min-h-11 items-center gap-3 rounded-xl text-sm font-medium transition-colors", rail ? "justify-center px-0" : "px-3", isActive ? "text-brand-strong" : "text-muted hover:bg-surface-2 hover:text-ink")}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId={`side-active-${rail ? "r" : "f"}`} className="absolute inset-0 rounded-xl bg-brand-soft" transition={{ type: "spring", stiffness: 420, damping: 38 }} />}
                  <n.icon className="relative size-[18px] shrink-0" />
                  {!rail && <span className="relative flex-1 truncate">{n.label}</span>}
                  {!!n.badge && (rail ? <span className="absolute top-1.5 right-2 size-2 rounded-full bg-danger" /> : <span className="relative rounded-full bg-danger px-1.5 text-[11px] font-semibold text-white">{n.badge}</span>)}
                </>
              )}
            </NavLink>
          </div>
        );
      })}
    </nav>
  );
}

export function DashboardShell({ nav, title, children }: { nav: NavItem[]; title: string; children: ReactNode }) {
  const { user, logout } = useAuth();
  const { connected } = useLive();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { collapsed, toggle } = useSidebar();
  const loc = useLocation();
  const signOut = async () => { await logout(); navigate("/login"); };
  const current = [...nav].sort((a, b) => b.to.length - a.to.length).find((n) => (n.end ? loc.pathname === n.to : loc.pathname.startsWith(n.to)));
  useEffect(() => setOpen(false), [loc.pathname]);
  return (
    <div className="min-h-screen bg-bg">
      {/* App header: solid, full width, fixed. Content gets an exact 64px offset (pt-16), so nothing scrolls under it. */}
      <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-center gap-2 border-b border-line bg-surface px-3 shadow-[0_1px_0_rgb(0_0_0/0.02)] md:px-4">
        <button className="hit grid size-10 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-ink md:hidden cursor-pointer" aria-label="Open menu" onClick={() => setOpen(true)}><Menu className="size-5" /></button>
        <button className="hit hidden size-10 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-ink md:grid cursor-pointer" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={toggle}>
          {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
        </button>
        <div className="min-w-0"><Logo to={user ? homeFor(user.role) : "/"} /></div>
        <span className="mx-2 hidden h-6 w-px bg-line lg:block" />
        <p className="hidden truncate text-sm font-medium text-muted lg:block">{title}{current ? <span className="text-ink"> / {current.label}</span> : null}</p>
        <div className="ml-auto flex items-center gap-1 md:gap-2">
          <span className={cx("hidden items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium sm:inline-flex", connected ? "border-ok/30 bg-ok-soft text-ok" : "border-warn/30 bg-warn-soft text-warn")} title="Real-time updates">
            <span className={cx("size-2 rounded-full", connected ? "bg-ok animate-pulse" : "bg-warn")} />{connected ? "Live" : "Reconnecting"}
          </span>
          <Link to="/" className="hit hidden min-h-10 items-center rounded-xl px-3 text-sm text-muted hover:bg-surface-2 hover:text-ink md:inline-flex">Clinic website</Link>
          <ThemeToggle />
          <div className="hidden items-center gap-2 border-l border-line pl-3 sm:flex">
            <Avatar name={user?.name ?? "User"} size={32} />
            <div className="hidden max-w-40 leading-tight xl:block"><p className="truncate text-sm font-semibold">{user?.name}</p><p className="truncate text-xs text-muted capitalize">{user?.role}</p></div>
            <button onClick={signOut} className="hit grid size-10 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-ink cursor-pointer" aria-label="Sign out" title="Sign out"><LogOut className="size-[18px]" /></button>
          </div>
        </div>
      </header>

      {/* Desktop / tablet sidebar */}
      <aside className={cx("fixed top-16 bottom-0 left-0 z-30 hidden flex-col border-r border-line bg-surface transition-[width] duration-200 md:flex", collapsed ? "w-[72px]" : "w-64")}>
        <SideNav nav={nav} title={title} rail={collapsed} />
        {!collapsed && <p className="border-t border-line px-5 py-3 text-[11px] text-muted">Signed in as {user?.email}</p>}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-50 bg-black/40 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-surface shadow-2xl md:hidden" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: "tween", duration: 0.2 }}>
              <div className="flex h-16 items-center justify-between border-b border-line px-4"><Logo to={user ? homeFor(user.role) : "/"} /><button className="hit grid size-10 place-items-center rounded-xl hover:bg-surface-2 cursor-pointer" aria-label="Close menu" onClick={() => setOpen(false)}><X className="size-5" /></button></div>
              <SideNav nav={nav} title={title} rail={false} onNavigate={() => setOpen(false)} />
              <div className="border-t border-line p-3">
                <Link to="/" className="flex min-h-11 items-center rounded-xl px-3 text-sm text-muted hover:bg-surface-2">Clinic website</Link>
                <Button variant="secondary" className="mt-2 w-full" onClick={signOut}><LogOut className="size-4" />Sign out</Button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className={cx("pt-16 transition-[padding] duration-200", collapsed ? "md:pl-[72px]" : "md:pl-64")}>
        <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-6 md:px-6 lg:px-8 lg:py-8">
          {/* Enter-only page transition. No exit/AnimatePresence "wait": an exit that never finishes left pages blank (opacity 0). */}
          <ErrorBoundary resetKey={loc.pathname}>
            <motion.div key={loc.pathname} initial={{ opacity: 0.001, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: "easeOut" }} className="min-w-0">
              {children}
            </motion.div>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
