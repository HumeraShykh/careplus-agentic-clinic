/**
 * Live client configuration on the frontend. The admin edits clinic settings in the FDE Workspace; the server
 * broadcasts "config" over SSE and every open page re-renders with the new name, hours, fees and services.
 */
import { useMemo } from "react";
import { clinic, hours, services } from "../data/clinic.ts";
import type { DayHours, Service } from "../types/clinic.ts";
import { useApi } from "./live.tsx";

interface ClinicPayload { clinic: typeof clinic; hours: DayHours[]; services: Service[]; languages: Record<string, boolean>; bookingDates: string[] }
const ALL_SERVICES = [...services];

function apply(d: ClinicPayload) {
  Object.assign(clinic, d.clinic);
  hours.splice(0, hours.length, ...d.hours);
  const byId = new Map(d.services.map((s) => [s.id, s]));
  services.splice(0, services.length, ...ALL_SERVICES.filter((s) => byId.has(s.id)).map((s) => Object.assign(s, byId.get(s.id))));
  document.title = `${clinic.name} — Patient portal`;
}

export function useClinicConfig() {
  const { data } = useApi<ClinicPayload>("/clinic", ["config", "settings"]);
  useMemo(() => data && apply(data), [data]);
  return data;
}

export type FlagMap = { onlineBooking: boolean; aiAssistant: boolean; criticAgent: boolean; labReportsPortal: boolean; llmMode: boolean };
const sid = () => {
  let s = localStorage.getItem("cp-chat-session");
  if (!s) localStorage.setItem("cp-chat-session", (s = `s-${Math.random().toString(36).slice(2, 10)}`));
  return s;
};
/** Feature flags evaluated for this user/session (staged rollout), updated live. */
export function useFlags() {
  return useApi<FlagMap>(`/flags?sid=${sid()}`, ["config", "settings"]).data;
}
