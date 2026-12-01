/** Real slot picker: doctor → date → free time. Data comes live from the API (doctor availability). */
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays } from "lucide-react";
import { useEffect, useState } from "react";
import { doctorPortraits } from "../data/photos.ts";
import { prettyDate, prettyTime } from "../shared/time.ts";
import type { AvatarId } from "../types/clinic.ts";
import { useApi } from "../lib/live.tsx";
import type { DoctorT, SlotT } from "../lib/types.ts";
import { Avatar, Badge, cx, Skeleton } from "./ui.tsx";

export function DoctorChooser({ doctors, value, onChange }: { doctors: DoctorT[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {doctors.map((d) => (
        <button key={d.id} type="button" onClick={() => onChange(d.id)}
          className={cx("flex items-center gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer", value === d.id ? "border-brand bg-brand-soft/60 ring-4 ring-brand/10" : "border-line hover:border-brand/40 hover:bg-surface-2")}>
          <Avatar src={doctorPortraits[d.avatar as AvatarId]?.src} name={d.name} size={40} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{d.name}</p>
            <p className="truncate text-xs text-muted">{d.specialty}</p>
            {d.nextAvailable ? <p className="mt-0.5 text-xs text-brand">Next: {prettyDate(d.nextAvailable.date)}, {prettyTime(d.nextAvailable.time)}</p> : <p className="mt-0.5 text-xs text-muted">No slots in the next 2 weeks</p>}
          </div>
        </button>
      ))}
    </div>
  );
}

export function SlotPicker({ doctorId, dates, value, onChange, startDate }: { doctorId: string; dates: string[]; value: { date: string; time: string } | null; onChange: (v: { date: string; time: string } | null) => void; startDate?: string }) {
  const first = value?.date ?? (startDate && dates.includes(startDate) ? startDate : dates[0]);
  const [date, setDate] = useState(first);
  useEffect(() => {
    setDate(first);
  }, [doctorId]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data, loading } = useApi<{ slots: SlotT[] }>(doctorId ? `/doctors/${doctorId}/slots?date=${date}` : null, ["appointments", "availability", "doctors"]);
  const slots = data?.slots ?? [];
  const free = slots.filter((s) => s.status === "free").length;
  return (
    <div>
      <div className="scroll-thin -mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
        {dates.map((d) => {
          const [wd, day, mon] = prettyDate(d).split(" ");
          return (
            <button key={d} type="button" onClick={() => { setDate(d); onChange(null); }}
              className={cx("flex w-16 shrink-0 flex-col items-center rounded-xl border py-2 transition-all cursor-pointer", d === date ? "border-brand bg-brand text-white dark:text-[#04201d]" : "border-line hover:border-brand/40")}>
              <span className="text-[11px] uppercase opacity-80">{wd}</span>
              <span className="font-display text-lg font-bold leading-tight">{day}</span>
              <span className="text-[11px] opacity-80">{mon}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 font-medium"><CalendarDays className="size-4 text-brand" />{prettyDate(date)}</span>
        {!loading && <Badge tone={free ? "ok" : "neutral"}>{free ? `${free} free` : "No free slots"}</Badge>}
      </div>
      <div className="mt-3 min-h-24">
        {loading ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : slots.length === 0 ? (
          <p className="rounded-xl bg-surface-2 p-4 text-center text-sm text-muted">The doctor is not in clinic on this day. Please choose another date.</p>
        ) : (
          <motion.div layout className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            <AnimatePresence>
              {slots.map((s, i) => {
                const active = value?.date === date && value.time === s.time;
                const disabled = s.status !== "free";
                return (
                  <motion.button key={`${date}${s.time}`} type="button" disabled={disabled} onClick={() => onChange({ date, time: s.time })}
                    initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.012 }}
                    className={cx("h-10 rounded-xl border text-sm font-medium transition-all",
                      active ? "border-brand bg-brand text-white shadow-md dark:text-[#04201d]" : disabled ? "cursor-not-allowed border-transparent bg-surface-2 text-muted/60 line-through" : "cursor-pointer border-line hover:border-brand hover:text-brand")}
                    title={disabled ? (s.status === "booked" ? "Already booked" : s.status === "blocked" ? "Unavailable" : "Time has passed") : "Available"}>
                    {prettyTime(s.time)}
                  </motion.button>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}
      </div>
    </div>
  );
}
