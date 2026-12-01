/**
 * SQLite persistence using Node's built-in `node:sqlite` (no native build step).
 * One shared database = a patient booking instantly appears on the doctor and admin dashboards.
 */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { AsyncLocalStorage } from "node:async_hooks";
import { DatabaseSync } from "node:sqlite";

export type Row = Record<string, unknown>;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, role TEXT NOT NULL, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL, phone TEXT, age INTEGER, doctor_id TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS doctors (id TEXT PRIMARY KEY, name TEXT NOT NULL, specialty TEXT NOT NULL, service_id TEXT NOT NULL,
  credentials TEXT, years INTEGER, languages TEXT, bio TEXT, avatar TEXT, active INTEGER NOT NULL DEFAULT 1, shifts TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS blocked_slots (doctor_id TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL, PRIMARY KEY (doctor_id, date, time));
CREATE TABLE IF NOT EXISTS appointments (id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, doctor_id TEXT NOT NULL, date TEXT NOT NULL,
  time TEXT NOT NULL, reason TEXT, status TEXT NOT NULL, source TEXT NOT NULL, notes TEXT, prescription TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_slot ON appointments(doctor_id, date, time) WHERE status = 'booked';
CREATE TABLE IF NOT EXISTS queries (id TEXT PRIMARY KEY, patient_id TEXT, doctor_id TEXT, service_id TEXT, text TEXT NOT NULL,
  reply TEXT, agent TEXT, intent TEXT, risk TEXT, status TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS escalations (id TEXT PRIMARY KEY, kind TEXT NOT NULL, query_id TEXT, patient_id TEXT, name TEXT, phone TEXT,
  risk TEXT, summary TEXT NOT NULL, status TEXT NOT NULL, decided_by TEXT, decision_note TEXT, created_at INTEGER NOT NULL, decided_at INTEGER);
CREATE TABLE IF NOT EXISTS lab_reports (id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, appointment_id TEXT, tests TEXT NOT NULL,
  status TEXT NOT NULL, summary TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS invoices (id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, appointment_id TEXT, items TEXT NOT NULL,
  total INTEGER NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS traces (id TEXT PRIMARY KEY, query_id TEXT, user_id TEXT, input TEXT NOT NULL, output TEXT NOT NULL, intent TEXT, lang TEXT,
  agent TEXT, path TEXT, steps TEXT, flags TEXT, ms INTEGER, mode TEXT, feedback TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mcp_calls (id INTEGER PRIMARY KEY AUTOINCREMENT, tool TEXT NOT NULL, args TEXT, result TEXT, ok INTEGER NOT NULL,
  ms INTEGER, source TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS memory (key TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS eval_runs (id TEXT PRIMARY KEY, summary TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS discovery (id TEXT PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS feedback (id TEXT PRIMARY KEY, trace_id TEXT, query_id TEXT, user_id TEXT, role TEXT, rating TEXT NOT NULL, comment TEXT,
  input TEXT, output TEXT, agent TEXT, status TEXT NOT NULL, resolution TEXT, created_at INTEGER NOT NULL, resolved_at INTEGER);
CREATE TABLE IF NOT EXISTS custom_evals (id TEXT PRIMARY KEY, category TEXT NOT NULL, input TEXT NOT NULL, expect TEXT NOT NULL, source TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS kb_custom (id TEXT PRIMARY KEY, title TEXT NOT NULL, text TEXT NOT NULL, keywords TEXT, source TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS readiness (key TEXT PRIMARY KEY, done INTEGER NOT NULL, note TEXT, updated_at INTEGER NOT NULL);
`;

export class Db {
  sql: DatabaseSync;
  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.sql = new DatabaseSync(path);
    this.sql.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    this.sql.exec(SCHEMA);
  }
  all<T = Row>(q: string, ...p: unknown[]): T[] {
    return this.sql.prepare(q).all(...(p as never[])) as T[];
  }
  get<T = Row>(q: string, ...p: unknown[]): T | undefined {
    return this.sql.prepare(q).get(...(p as never[])) as T | undefined;
  }
  run(q: string, ...p: unknown[]) {
    return this.sql.prepare(q).run(...(p as never[]));
  }
  tx<T>(fn: () => T): T {
    this.sql.exec("BEGIN");
    try {
      const out = fn();
      this.sql.exec("COMMIT");
      return out;
    } catch (e) {
      this.sql.exec("ROLLBACK");
      throw e;
    }
  }
}

let current: Db | null = null;
export function openDb(path: string): Db {
  current = new Db(path);
  return current;
}
/** Scoped DB override (used by the eval suite so test runs never touch live clinic data). */
const scoped = new AsyncLocalStorage<Db>();
export function withDb<T>(d: Db, fn: () => T): T {
  return scoped.run(d, fn);
}
export function db(): Db {
  const d = scoped.getStore() ?? current;
  if (!d) throw new Error("Database not opened");
  return d;
}

/** The deployment database, ignoring any eval sandbox (client configuration always comes from here). */
export const liveDb = () => current ?? db();

export const json = <T>(v: unknown, fallback: T): T => {
  if (typeof v !== "string") return fallback;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
};

export function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}
