/** Password hashing (scrypt) + opaque session tokens. Demo-grade, but no plaintext passwords. */
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { db } from "../db.ts";

export interface User {
  id: string;
  role: "patient" | "doctor" | "admin";
  name: string;
  email: string;
  phone: string | null;
  age: number | null;
  doctor_id: string | null;
}

export function hashPassword(pw: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pw, salt, 32).toString("hex")}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const a = scryptSync(pw, salt, 32);
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createSession(userId: string): string {
  const token = randomBytes(24).toString("hex");
  db().run("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)", token, userId, Date.now());
  return token;
}

export function userFromToken(token: string | undefined): User | null {
  if (!token) return null;
  return (
    db().get<User>(
      "SELECT u.id, u.role, u.name, u.email, u.phone, u.age, u.doctor_id FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?",
      token,
    ) ?? null
  );
}

declare module "express-serve-static-core" {
  interface Request {
    user?: User | null;
  }
}

export function attachUser(req: Request, _res: Response, next: NextFunction) {
  const h = req.headers.authorization;
  req.user = userFromToken(h?.startsWith("Bearer ") ? h.slice(7) : undefined);
  next();
}

export const requireRole =
  (...roles: User["role"][]) =>
  (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: "Please sign in." });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: "You do not have access to this area." });
    next();
  };
