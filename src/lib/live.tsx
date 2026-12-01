/** Live data: one SSE connection per tab; `useApi` refetches whenever a matching topic changes. */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { api, getToken } from "./api.ts";

type Listener = (topic: string) => void;
const LiveCtx = createContext<{ subscribe: (l: Listener) => () => void; connected: boolean }>({ subscribe: () => () => {}, connected: false });

export function LiveProvider({ children, token }: { children: ReactNode; token: string | null }) {
  const listeners = useRef(new Set<Listener>());
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    let es: EventSource | null = null;
    const open = () => {
      es?.close();
      es = new EventSource(`/api/events${token ? `?token=${token}` : ""}`);
      es.addEventListener("ready", () => setConnected(true));
      es.addEventListener("change", (e) => {
        const { topic } = JSON.parse((e as MessageEvent).data);
        listeners.current.forEach((l) => l(topic));
      });
      es.onerror = () => setConnected(false);
    };
    // Release the streaming connection when the page is hidden/unloaded (back-forward cache),
    // so browsers never run out of per-host connections across reloads and tabs.
    const hide = () => {
      es?.close();
      es = null;
    };
    const show = (e: PageTransitionEvent) => {
      if (e.persisted) {
        open();
        listeners.current.forEach((l) => l("*"));
      }
    };
    open();
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
      hide();
    };
  }, [token]);
  const subscribe = useCallback((l: Listener) => {
    listeners.current.add(l);
    return () => listeners.current.delete(l);
  }, []);
  return <LiveCtx.Provider value={{ subscribe, connected }}>{children}</LiveCtx.Provider>;
}
export const useLive = () => useContext(LiveCtx);

export function useApi<T>(path: string | null, topics: string[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(path));
  const { subscribe } = useLive();
  const key = topics.join(",");
  const load = useCallback(async () => {
    if (!path) return;
    try {
      setData(await api<T>(path));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    setLoading(Boolean(path));
    load();
  }, [load, path]);
  useEffect(() => {
    if (!key) return;
    const list = key.split(",");
    return subscribe((t) => (t === "*" || list.includes(t)) && load());
  }, [key, subscribe, load]);
  return { data, error, loading, reload: load, setData };
}

export const hasToken = () => Boolean(getToken());
