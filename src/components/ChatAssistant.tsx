/** Virtual assistant UI: chat with the multi-agent backend, rich result cards and a visible agent trace. */
import { AnimatePresence, motion } from "framer-motion";
import { Activity, AlertTriangle, ArrowUp, Bot, CalendarCheck, ChevronDown, FileText, LogIn, MessageCircle, Phone, Receipt, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { prettyTime } from "../shared/time.ts";
import { api, pkr } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import type { Step } from "../lib/types.ts";
import { Badge, cx, statusTone } from "./ui.tsx";

type Artifact = { type: string; [k: string]: any };
interface Msg { id: string; from: "user" | "bot"; text: string; artifacts?: Artifact[]; steps?: Step[]; path?: string[]; traceId?: string; critic?: { score: number } | null; ms?: number; mode?: "rules" | "llm"; rated?: "up" | "down" }

const SUGGESTIONS = ["Book a general checkup", "I have a toothache", "What are your clinic hours?", "How much is the Heart Check Package?", "Show my appointments", "Check report LAB-1001"];
const sessionId = () => {
  let s = localStorage.getItem("cp-chat-session");
  if (!s) localStorage.setItem("cp-chat-session", (s = `s-${Math.random().toString(36).slice(2, 10)}`));
  return s;
};

export function ChatPanel({ className, compact }: { className?: string; compact?: boolean }) {
  const { user } = useAuth();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, busy]);

  const send = async (message: string) => {
    if (!message.trim() || busy) return;
    setMsgs((m) => [...m, { id: `u${Date.now()}`, from: "user", text: message }]);
    setText("");
    setBusy(true);
    try {
      const r = await api<any>("/assistant/chat", { body: { message, sessionId: sessionId() } });
      setMsgs((m) => [...m, { id: r.traceId, from: "bot", text: r.reply, artifacts: r.artifacts, steps: r.steps, path: r.path, traceId: r.traceId, critic: r.critic, ms: r.ms, mode: r.mode }]);
    } catch (e) {
      setMsgs((m) => [...m, { id: `e${Date.now()}`, from: "bot", text: (e as Error).message }]);
    } finally {
      setBusy(false);
    }
  };
  const rate = async (m: Msg, value: "up" | "down") => {
    setMsgs((all) => all.map((x) => (x.id === m.id ? { ...x, rated: value } : x)));
    await api("/assistant/feedback", { body: { traceId: m.traceId, value } }).catch(() => {});
  };

  return (
    <div className={cx("flex min-h-0 flex-col", className)}>
      <div className="scroll-thin flex-1 space-y-4 overflow-y-auto p-4">
        {msgs.length === 0 && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            <div className="rounded-2xl bg-surface-2 p-4 text-sm leading-relaxed">
              <p className="font-semibold">Hello{user ? `, ${user.name.split(" ")[0]}` : ""}. How can we help today?</p>
              <p className="mt-1 text-muted">I can book and manage appointments, suggest the right doctor for your symptoms, share fees and clinic hours, and check lab reports. For emergencies, call Rescue 1122.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.slice(0, compact ? 4 : 6).map((s) => (
                <button key={s} onClick={() => send(s)} className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink transition hover:border-brand hover:text-brand cursor-pointer">{s}</button>
              ))}
            </div>
          </motion.div>
        )}
        <AnimatePresence initial={false}>
          {msgs.map((m) => (
            <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className={cx("flex", m.from === "user" ? "justify-end" : "justify-start")}>
              {m.from === "user" ? (
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-sm text-white dark:text-[#04201d]">{m.text}</div>
              ) : (
                <div className="max-w-[92%] space-y-2">
                  <div className="whitespace-pre-line rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3 text-sm leading-relaxed">{m.text}</div>
                  {m.artifacts?.map((a, i) => <ArtifactView key={i} a={a} onSend={send} signedIn={Boolean(user)} />)}
                  {m.mode && <p className="text-[11px] text-muted">{m.mode === "llm" ? "OpenAI-assisted execution" : "Deterministic safety / fallback"}</p>}
                  {m.steps && <TraceToggle m={m} onRate={rate} />}
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        {busy && (
          <div className="flex items-center gap-2 text-xs text-muted">
            <span className="flex gap-1">{[0, 1, 2].map((i) => <motion.span key={i} className="size-1.5 rounded-full bg-brand" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1, delay: i * 0.15 }} />)}</span>
            Agents are working on it…
          </div>
        )}
        <div ref={end} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="border-t border-line p-3">
        <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface p-1.5 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your message…" aria-label="Message" className="h-9 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-muted/70" />
          <button type="submit" disabled={!text.trim() || busy} aria-label="Send" className="hit grid size-10 place-items-center rounded-xl bg-brand text-white transition hover:bg-brand-strong disabled:opacity-40 cursor-pointer dark:text-[#04201d]"><ArrowUp className="size-4" /></button>
        </div>
        <p className="mt-2 text-center text-[11px] text-muted">Fictional demo only. Do not enter real patient data. In an emergency seek immediate medical care.</p>
      </form>
    </div>
  );
}

function ArtifactView({ a, onSend, signedIn }: { a: Artifact; onSend: (t: string) => void; signedIn: boolean }) {
  const box = "rounded-2xl border border-line bg-surface p-3 text-sm";
  switch (a.type) {
    case "slots":
      return (
        <div className={box}>
          <p className="mb-2 text-xs font-medium text-muted">{a.doctor} · {a.prettyDate}</p>
          <div className="flex flex-wrap gap-1.5">
            {a.slots.map((t: string) => {
              const action = a.appointmentId ? `Reschedule ${a.appointmentId} to ${a.date} ${t}` : a.canBook ? `Book ${t} on ${a.date} with ${a.doctor}` : null;
              return action ? (
                <button key={t} onClick={() => onSend(action)} className="rounded-lg border border-brand/30 bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-strong transition hover:bg-brand hover:text-white cursor-pointer">{prettyTime(t)}</button>
              ) : (
                <span key={t} className="rounded-lg bg-surface-2 px-2.5 py-1 text-xs">{prettyTime(t)}</span>
              );
            })}
          </div>
        </div>
      );
    case "booking":
      return (
        <div className={cx(box, "flex items-center gap-3 border-ok/30 bg-ok-soft")}>
          <CalendarCheck className="size-5 text-ok" />
          <div><p className="font-semibold">Appointment confirmed · {a.id}</p><p className="text-xs text-muted">{a.doctor} · {a.when}</p></div>
        </div>
      );
    case "emergency":
      return (
        <div className={cx(box, "border-danger/30 bg-danger-soft")}>
          <p className="flex items-center gap-2 font-semibold text-danger"><AlertTriangle className="size-4" />Emergency numbers</p>
          <div className="mt-2 flex flex-wrap gap-2">{a.numbers.map((n: any) => <a key={n.tel} href={`tel:${n.tel}`} className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-white"><Phone className="size-3.5" />{n.label}</a>)}</div>
          <p className="mt-2 text-xs text-muted">{a.ticketId ? `Reference ${a.ticketId} · pending doctor review` : "Ticket unavailable. Seek emergency care now."}</p>
        </div>
      );
    case "appointments":
      return a.items.length ? (
        <div className={cx(box, "divide-y divide-line p-0")}>
          {a.items.map((x: any) => (
            <div key={x.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <div><p className="text-xs font-semibold">{x.doctor}</p><p className="text-xs text-muted">{x.when} · {x.id}</p></div>
              {signedIn && x.status === "booked" && <button onClick={() => onSend(`Cancel ${x.id}`)} className="text-xs font-medium text-danger hover:underline cursor-pointer">Cancel</button>}
            </div>
          ))}
        </div>
      ) : null;
    case "fees":
      return (
        <div className={cx(box, "p-0")}>
          {a.rows.map((r: any) => <div key={r.item} className="flex justify-between gap-4 border-b border-line px-3 py-2 text-xs last:border-0"><span>{r.item}</span><span className="font-semibold whitespace-nowrap">{r.amount}</span></div>)}
        </div>
      );
    case "lab":
      return (
        <div className={cx(box, "space-y-2")}>
          {a.items.map((r: any) => <div key={r.id} className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-xs"><FileText className="size-4 text-brand" />{r.id} · {r.tests.join(", ")}</span><Badge tone={statusTone(r.status)}>{r.status}</Badge></div>)}
        </div>
      );
    case "invoices":
      return (
        <div className={cx(box, "space-y-2")}>
          {a.items.map((r: any) => <div key={r.id} className="flex items-center justify-between text-xs"><span className="flex items-center gap-2"><Receipt className="size-4 text-brand" />{r.id} · {pkr(r.total)}</span><Badge tone={statusTone(r.status)}>{r.status}</Badge></div>)}
          <Link to="/patient/invoices" className="block text-xs font-medium text-brand hover:underline">Open invoices</Link>
        </div>
      );
    case "ticket":
      return <div className={cx(box, "text-xs")}>Callback request <b>{a.id}</b> sent to reception.</div>;
    case "sources":
      return a.items.length ? <p className="px-1 text-[11px] text-muted">Sources: {a.items.map((s: any) => s.title).join(" · ")}</p> : null;
    case "signin":
      return signedIn ? null : (
        <Link to="/login" className="inline-flex items-center gap-2 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white dark:text-[#04201d]"><LogIn className="size-3.5" />Sign in to continue</Link>
      );
    default:
      return null;
  }
}

function TraceToggle({ m, onRate }: { m: Msg; onRate: (m: Msg, v: "up" | "down") => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="px-1">
      <div className="flex items-center gap-3 text-[11px] text-muted">
        <button onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"><Activity className="size-3.5" />How this was answered<ChevronDown className={cx("size-3 transition", open && "rotate-180")} /></button>
        {m.critic && <span>Quality {Math.round(m.critic.score * 100)}%</span>}
        <span className="ml-auto flex gap-1">
          <button aria-label="Helpful" onClick={() => onRate(m, "up")} className={cx("hit rounded p-1 hover:bg-surface-2 cursor-pointer", m.rated === "up" && "text-ok")}><ThumbsUp className="size-3.5" /></button>
          <button aria-label="Not helpful" onClick={() => onRate(m, "down")} className={cx("hit rounded p-1 hover:bg-surface-2 cursor-pointer", m.rated === "down" && "text-danger")}><ThumbsDown className="size-3.5" /></button>
        </span>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <TraceSteps steps={m.steps ?? []} path={m.path} ms={m.ms} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const KIND_TONE: Record<string, string> = { thought: "text-accent", action: "text-brand", observation: "text-muted", handoff: "text-warn", guardrail: "text-ok", critic: "text-ok", hitl: "text-danger", plan: "text-accent", memory: "text-muted", final: "text-ink" };
export function TraceSteps({ steps, path, ms }: { steps: Step[]; path?: string[]; ms?: number }) {
  return (
    <div className="mt-2 rounded-xl border border-line bg-surface-2 p-3 text-[11px] leading-relaxed">
      {path && <p className="mb-2 font-medium text-ink">{path.join(" → ")}{ms !== undefined && <span className="text-muted"> · {ms} ms</span>}</p>}
      <ol className="space-y-1.5">
        {steps.map((s, i) => (
          <li key={i} className="grid grid-cols-[92px_1fr] gap-2">
            <span className={cx("font-semibold uppercase tracking-wide", KIND_TONE[s.kind])}>{s.kind === "action" ? "MCP call" : s.kind}</span>
            <span className="min-w-0 break-words text-muted"><b className="font-medium text-ink">{s.agent}</b> · {s.detail}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const o = () => setOpen(true);
    window.addEventListener("cp:open-assistant", o);
    return () => window.removeEventListener("cp:open-assistant", o);
  }, []);
  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 20, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.97 }} transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="fixed right-4 bottom-24 z-40 flex h-[min(640px,calc(100vh-8rem))] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-line bg-bg shadow-2xl">
            <div className="flex items-center gap-3 border-b border-line bg-surface px-4 py-3">
              <span className="grid size-9 place-items-center rounded-xl bg-brand-soft text-brand"><Bot className="size-5" /></span>
              <div className="flex-1"><p className="text-sm font-semibold">CarePlus Assistant</p><p className="flex items-center gap-1.5 text-[11px] text-muted"><span className="size-1.5 rounded-full bg-ok" />Available 24/7</p></div>
              <button onClick={() => setOpen(false)} aria-label="Close assistant" className="rounded-lg p-1.5 text-muted hover:bg-surface-2 cursor-pointer"><X className="size-5" /></button>
            </div>
            <ChatPanel className="flex-1" compact />
          </motion.div>
        )}
      </AnimatePresence>
      <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={() => setOpen((o) => !o)} aria-label={open ? "Close assistant" : "Open assistant"}
        className="fixed right-4 bottom-4 z-40 flex h-14 items-center gap-2 rounded-full bg-brand px-5 font-medium text-white shadow-xl cursor-pointer dark:text-[#04201d]">
        {open ? <X className="size-5" /> : <MessageCircle className="size-5" />}<span className="hidden text-sm sm:inline">{open ? "Close" : "Ask our assistant"}</span>
      </motion.button>
    </>
  );
}
