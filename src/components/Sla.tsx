/** Live SLA countdown for the human-in-the-loop queue. */
import { Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { cx } from "./ui.tsx";

const fmt = (ms: number) => {
  const m = Math.floor(Math.abs(ms) / 60000);
  if (m >= 120) return `${Math.floor(m / 60)} h ${m % 60} m`;
  return `${m}:${String(Math.floor((Math.abs(ms) % 60000) / 1000)).padStart(2, "0")}`;
};
export function SlaTimer({ due, minutes, decidedAt }: { due?: number; minutes?: number; decidedAt?: number | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (decidedAt || !due) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [due, decidedAt]);
  if (!due) return null;
  if (decidedAt) {
    const late = decidedAt > due;
    return <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", late ? "bg-danger-soft text-danger" : "bg-ok-soft text-ok")}><Timer className="size-3" />{late ? "Answered after SLA" : "Within SLA"}</span>;
  }
  const left = due - now;
  const pct = minutes ? Math.max(0, Math.min(100, (left / (minutes * 60000)) * 100)) : 0;
  const tone = left < 0 ? "bg-danger-soft text-danger" : pct < 33 ? "bg-warn-soft text-warn" : "bg-ok-soft text-ok";
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums", tone)} title={`SLA ${minutes} minutes`}>
      <Timer className="size-3" />{left < 0 ? `Overdue ${fmt(left)}` : `${fmt(left)} left`}
    </span>
  );
}
