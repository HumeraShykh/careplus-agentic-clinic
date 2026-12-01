/** Lightweight animated SVG charts (no chart library). */
import { motion } from "framer-motion";

export function BarChart({ data, height = 180 }: { data: { label: string; value: number; value2?: number }[]; height?: number }) {
  const max = Math.max(1, ...data.flatMap((d) => [d.value, d.value2 ?? 0]));
  // Pixel heights: % heights inside nested flex items resolve to 0 in Safari/WebKit (blank chart).
  const plot = height - 26;
  const h = (v: number) => (v > 0 ? Math.max(3, Math.round((v / max) * plot)) : 0);
  return (
    <div className="flex items-end gap-3" style={{ height }}>
      {data.map((d, i) => (
        <div key={d.label} className="flex flex-1 flex-col items-center gap-2">
          <div className="flex w-full items-end justify-center gap-1" style={{ height: plot }}>
            <motion.div initial={{ height: 0 }} animate={{ height: h(d.value) }} transition={{ delay: i * 0.05, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-6 rounded-t-md bg-brand" title={`${d.value}`} />
            {d.value2 !== undefined && (
              <motion.div initial={{ height: 0 }} animate={{ height: h(d.value2) }} transition={{ delay: i * 0.05 + 0.1, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-6 rounded-t-md bg-accent/70" title={`${d.value2}`} />
            )}
          </div>
          <span className="text-[11px] text-muted">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function HBars({ data }: { data: { label: string; value: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="space-y-3">
      {data.map((d, i) => (
        <div key={d.label}>
          <div className="mb-1 flex justify-between text-sm"><span className="truncate">{d.label}</span><span className="font-medium">{d.value}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2">
            <motion.div initial={{ width: 0 }} animate={{ width: `${(d.value / max) * 100}%` }} transition={{ delay: i * 0.05, duration: 0.6 }} className="h-full rounded-full bg-brand" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Donut({ value, label, size = 120 }: { value: number; label: string; size?: number }) {
  const r = 46, c = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="-rotate-90" style={{ width: size, height: size }}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="8" />
        <motion.circle cx="50" cy="50" r={r} fill="none" stroke="var(--brand)" strokeWidth="8" strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value / 100) }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} />
      </svg>
      <div className="absolute text-center">
        <p className="font-display text-2xl font-bold">{value}%</p>
        <p className="text-[11px] text-muted">{label}</p>
      </div>
    </div>
  );
}

/** Percentage line chart (0–100) with an optional target line, e.g. eval pass-rate history. */
export function LineChart({ data, target, height = 180 }: { data: { label: string; value: number }[]; target?: number; height?: number }) {
  const W = 600, H = 200, P = 24;
  const x = (i: number) => (data.length < 2 ? W / 2 : P + (i * (W - 2 * P)) / (data.length - 1));
  const y = (v: number) => H - P - (v / 100) * (H - 2 * P);
  const d = data.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join(" ");
  return (
    <div className="w-full min-w-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" style={{ maxHeight: height }} role="img" aria-label="Line chart">
        {[0, 50, 100].map((g) => <line key={g} x1={P} x2={W - P} y1={y(g)} y2={y(g)} stroke="var(--border)" strokeDasharray="3 4" />)}
        {target !== undefined && <line x1={P} x2={W - P} y1={y(target)} y2={y(target)} stroke="var(--warn)" strokeDasharray="6 4" />}
        {data.length > 0 && <motion.path d={d} fill="none" stroke="var(--brand)" strokeWidth="3" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6 }} vectorEffect="non-scaling-stroke" />}
        {data.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.value)} r="4" fill="var(--surface)" stroke="var(--brand)" strokeWidth="2" vectorEffect="non-scaling-stroke"><title>{`${p.label}: ${p.value}%`}</title></circle>)}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-muted"><span>{data[0]?.label ?? ""}</span>{target !== undefined && <span className="text-warn">Target {target}%</span>}<span>{data[data.length - 1]?.label ?? ""}</span></div>
    </div>
  );
}
