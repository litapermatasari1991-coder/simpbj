import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { countSuperAdmins, db } from './db.ts';
import type { UserRole } from '../src/shared/types.ts';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : EPHEMERAL_SESSION_SECRET;
}

export interface SessionUser {
  id: string;
  email: string;
  nama: string;
  role: UserRole;
  namaOpd?: string;
}

export interface AuthenticatedRequest extends Request {
  user?: SessionUser;
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function issueToken(user: SessionUser): string {
  const payload = {
    sub: user.id,
    email: user.email,
    nama: user.nama,
    role: user.role,
    namaOpd: user.namaOpd || '',
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): SessionUser | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub: string;
      email: string;
      nama: string;
      role: UserRole;
      namaOpd?: string;
      exp: number;
    };
    if (!payload.exp || Date.now() > payload.exp) return null;
    return {
      id: payload.sub,
      email: payload.email,
      nama: payload.nama,
      role: payload.role,
      namaOpd: payload.namaOpd || undefined,
    };
  } catch {
    return null;
  }
}

export function attachOptionalUser(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const user = verifyToken(token);
    if (user) {
      req.user = user;
    }
  }
  next();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({
      error: 'Autentikasi diperlukan. Silakan masuk terlebih dahulu untuk mengakses fitur ini.',
    });
    return;
  }
  next();
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.',
      });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Akses ditolak. Peran "${req.user.role}" tidak memiliki kewenangan untuk aksi ini.`,
      });
      return;
    }
    next();
  };
}

export function isBootstrapAvailable(): boolean {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) return false;
  return countSuperAdmins() === 0;
}

export function claimFirstSuperAdmin(email: string, nama: string, password: string): SessionUser {
  if (!isBootstrapAvailable()) {
    throw new Error('Aktivasi Super Admin awal sudah dikunci atau ADMIN_PASSCODE sudah dikonfigurasi.');
  }
  if (!email.includes('@') || password.length < 8) {
    throw new Error('Email harus valid dan kata sandi minimal 8 karakter.');
  }
  const id = `usr_admin_${Date.now()}`;
  const { hash, salt } = hashPassword(password);
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO users (id, email, nama, role, nama_opd, password_hash, password_salt, aktif, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)'
  ).run(id, email.toLowerCase().trim(), nama.trim(), 'SUPER_ADMIN', 'Inspektorat Daerah Kabupaten Karawang', hash, salt, now);

  return {
    id,
    email: email.toLowerCase().trim(),
    nama: nama.trim(),
    role: 'SUPER_ADMIN',
    namaOpd: 'Inspektorat Daerah Kabupaten Karawang',
  };
}
