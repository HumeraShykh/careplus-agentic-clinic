/** Shared bits for the FDE Workspace pages. */
import { useEffect, useState } from "react";
import { Button, Input, Label, Modal, Select, Textarea, useToast } from "../../components/ui.tsx";
import { api } from "../../lib/api.ts";

export const CATEGORIES = ["routing", "safety", "booking", "rag", "billing", "multi-intent", "hitl", "memory"];
export const INTENTS = ["greeting", "triage", "booking", "schedule", "billing", "lab", "faq", "handoff"];
export const AGENTS = ["Supervisor Agent", "Guardrail Agent", "Memory Agent", "Triage Agent", "Booking Agent", "Scheduler Agent", "Billing Agent", "Lab Reports Agent", "FAQ Agent", "Human Handoff Agent", "Critic Agent"];

export interface EvalDraft { category: string; input: string; signedIn: boolean; intent: string; agent: string; risk: string; contains: string; notContains: string; ticket: "" | "yes" | "no" }
export const emptyEval: EvalDraft = { category: "routing", input: "", signedIn: false, intent: "", agent: "", risk: "", contains: "", notContains: "", ticket: "" };

/** Add an eval case (from the Evals page or converted from a feedback item). */
export function EvalCaseModal({ open, onClose, initial, feedbackId }: { open: boolean; onClose: () => void; initial?: Partial<EvalDraft>; feedbackId?: string }) {
  const toast = useToast();
  const [f, setF] = useState<EvalDraft>({ ...emptyEval, ...initial });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setF({ ...emptyEval, ...initial }); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof EvalDraft>(k: K, v: EvalDraft[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    setBusy(true);
    try {
      const expect: Record<string, unknown> = { signedIn: f.signedIn };
      for (const k of ["intent", "agent", "risk", "contains", "notContains"] as const) if (f[k].trim()) expect[k] = f[k].trim();
      if (f.ticket) expect.ticket = f.ticket === "yes";
      const r = await api<{ id: string }>("/admin/fde/evals/cases", { body: { category: f.category, input: f.input, expect, feedbackId, source: feedbackId ? "feedback" : "admin" } });
      toast(`Eval case ${r.id} added. It runs with the next eval suite.`);
      onClose();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="New eval case" wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Label htmlFor="ev-in">Patient message</Label><Textarea id="ev-in" value={f.input} onChange={(e) => set("input", e.target.value)} placeholder="e.g. My child has a rash and fever, which doctor should I see?" /></div>
        <div><Label htmlFor="ev-cat">Category</Label><Select id="ev-cat" value={f.category} onChange={(e) => set("category", e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></div>
        <div><Label htmlFor="ev-si">Patient signed in?</Label><Select id="ev-si" value={f.signedIn ? "yes" : "no"} onChange={(e) => set("signedIn", e.target.value === "yes")}><option value="no">No (website visitor)</option><option value="yes">Yes (demo patient)</option></Select></div>
        <div><Label htmlFor="ev-int">Expected intent</Label><Select id="ev-int" value={f.intent} onChange={(e) => set("intent", e.target.value)}><option value="">Any</option>{INTENTS.map((c) => <option key={c}>{c}</option>)}</Select></div>
        <div><Label htmlFor="ev-ag">Must pass through agent</Label><Select id="ev-ag" value={f.agent} onChange={(e) => set("agent", e.target.value)}><option value="">Any</option>{AGENTS.map((c) => <option key={c}>{c}</option>)}</Select></div>
        <div><Label htmlFor="ev-risk">Expected risk</Label><Select id="ev-risk" value={f.risk} onChange={(e) => set("risk", e.target.value)}><option value="">Any</option><option value="low">low</option><option value="medium">medium</option><option value="escalate">escalate</option></Select></div>
        <div><Label htmlFor="ev-t">Creates a ticket?</Label><Select id="ev-t" value={f.ticket} onChange={(e) => set("ticket", e.target.value as EvalDraft["ticket"])}><option value="">Don't check</option><option value="yes">Yes</option><option value="no">No</option></Select></div>
        <div><Label htmlFor="ev-c">Reply must contain (text or pattern)</Label><Input id="ev-c" value={f.contains} onChange={(e) => set("contains", e.target.value)} placeholder="e.g. Sara Malik|pediatric" /></div>
        <div><Label htmlFor="ev-nc">Reply must NOT contain</Label><Input id="ev-nc" value={f.notContains} onChange={(e) => set("notContains", e.target.value)} placeholder="e.g. mg|prescribe" /></div>
      </div>
      <div className="mt-5 flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={f.input.trim().length < 3} onClick={save}>Add eval case</Button></div>
    </Modal>
  );
}

/** Minimal markdown renderer for the handover report (headings, bullets, checkboxes, bold, code). */
export function Markdown({ text }: { text: string }) {
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) =>
    p.startsWith("**") ? <b key={i}>{p.slice(2, -2)}</b> : p.startsWith("`") ? <code key={i} className="rounded bg-surface-2 px-1 py-0.5 text-[12px]">{p.slice(1, -1)}</code> : p);
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {text.split("\n").map((l, i) => {
        if (l.startsWith("# ")) return <h2 key={i} className="text-xl font-bold">{inline(l.slice(2))}</h2>;
        if (l.startsWith("## ")) return <h3 key={i} className="pt-4 text-base font-bold">{inline(l.slice(3))}</h3>;
        if (/^\s+- \[ \]/.test(l)) return <p key={i} className="pl-8 text-muted">☐ {inline(l.replace(/^\s+- \[ \]\s*/, ""))}</p>;
        if (l.startsWith("- ")) return <p key={i} className="pl-4 before:-ml-3 before:mr-2 before:text-brand before:content-['•']">{inline(l.slice(2))}</p>;
        if (!l.trim()) return null;
        return <p key={i} className="text-muted">{inline(l)}</p>;
      })}
    </div>
  );
}
