import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, getToken, setToken } from "./api.ts";

export interface User { id: string; role: "patient" | "doctor" | "admin"; name: string; email: string; phone: string | null; age: number | null; doctorId: string | null }
interface AuthState {
  user: User | null;
  token: string | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (b: { name: string; email: string; password: string; phone?: string }) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}
const Ctx = createContext<AuthState>(null as never);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setTok] = useState<string | null>(getToken());
  const [ready, setReady] = useState(false);
  const refresh = async () => {
    if (!getToken()) return setReady(true);
    try {
      setUser((await api<{ user: User }>("/auth/me")).user);
    } catch {
      setToken(null);
      setTok(null);
      setUser(null);
    } finally {
      setReady(true);
    }
  };
  useEffect(() => {
    refresh();
  }, []);
  const accept = (r: { token: string; user: User }) => {
    setToken(r.token);
    setTok(r.token);
    setUser(r.user);
    return r.user;
  };
  const value: AuthState = {
    user, token, ready, refresh,
    login: async (email, password) => accept(await api("/auth/login", { body: { email, password } })),
    register: async (b) => accept(await api("/auth/register", { body: b })),
    logout: async () => {
      await api("/auth/logout", { body: {} }).catch(() => {});
      setToken(null);
      setTok(null);
      setUser(null);
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
export const homeFor = (role: User["role"]) => `/${role}`;
