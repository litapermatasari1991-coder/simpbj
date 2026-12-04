import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  AuditFinding,
  ExecutionRecord,
  OpdNote,
  PokirProposal,
  RiskConfig,
  RupChangeRecord,
  RupPackage,
  SyncLogEntry,
  UserAccount,
  UserRole,
} from '../src/shared/types.ts';
import { DEFAULT_RISK_CONFIG } from '../src/shared/riskEngine.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'simpbj.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    nama TEXT NOT NULL,
    role TEXT NOT NULL,
    nama_opd TEXT,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    aktif INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS rup_packages (
    id TEXT PRIMARY KEY,
    id_rup TEXT NOT NULL,
    tahun_anggaran INTEGER NOT NULL,
    nama_opd TEXT NOT NULL,
    nama_paket TEXT NOT NULL,
    pagu_anggaran REAL NOT NULL DEFAULT 0,
    metode_pengadaan TEXT NOT NULL,
    jenis_pengadaan TEXT NOT NULL,
    kategori_pengadaan TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(tahun_anggaran, id_rup)
  );

  CREATE TABLE IF NOT EXISTS rup_snapshots (
    id TEXT PRIMARY KEY,
    tahun_anggaran INTEGER NOT NULL,
    sumber TEXT NOT NULL,
    total_paket INTEGER NOT NULL,
    total_pagu REAL NOT NULL,
    created_at TEXT NOT NULL,
    payload_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS rup_changes (
    id TEXT PRIMARY KEY,
    snapshot_id TEXT NOT NULL,
    tanggal_terdeteksi TEXT NOT NULL,
    tahun_anggaran INTEGER NOT NULL,
    id_rup TEXT NOT NULL,
    payload_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS execution_records (
    id TEXT PRIMARY KEY,
    id_rup TEXT NOT NULL,
    tahun_anggaran INTEGER NOT NULL,
    nama_opd TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(tahun_anggaran, id_rup)
  );

  CREATE TABLE IF NOT EXISTS pokir_proposals (
    id TEXT PRIMARY KEY,
    id_pokir TEXT NOT NULL,
    tahun_anggaran INTEGER NOT NULL,
    nama_opd_pengampu TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(tahun_anggaran, id_pokir)
  );

  CREATE TABLE IF NOT EXISTS audit_findings (
    id TEXT PRIMARY KEY,
    nomor_temuan TEXT NOT NULL,
    tahun_anggaran INTEGER NOT NULL,
    nama_opd TEXT NOT NULL,
    status_tindak_lanjut TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS opd_notes (
    id TEXT PRIMARY KEY,
    nama_opd TEXT NOT NULL,
    tahun_anggaran INTEGER NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sync_logs (
    id TEXT PRIMARY KEY,
    waktu_sync TEXT NOT NULL,
    payload_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_kv (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_trail (
    id TEXT PRIMARY KEY,
    waktu TEXT NOT NULL,
    user_email TEXT NOT NULL,
    user_role TEXT NOT NULL,
    aksi TEXT NOT NULL,
    entitas TEXT NOT NULL,
    detail TEXT NOT NULL
  );
`);

export const DEFAULT_APP_SETTINGS: AppSettings = {
  namaInstansi: 'Inspektorat Daerah Kabupaten Karawang',
  namaPemda: 'Pemerintah Kabupaten Karawang',
  alamatInstansi: 'Jl. Jenderal Ahmad Yani No. 1, Karangpawitan, Kec. Karawang Barat, Kabupaten Karawang, Jawa Barat 41315',
  namaInspektur: 'Pejabat Inspektur Daerah (Dapat Dikonfigurasi)',
  nipInspektur: 'NIP. -',
  logoPemdaUrl: '',
  logoInspektoratUrl: '',
  autoSyncIntervalMenit: 360,
};

export function getRiskConfig(): RiskConfig {
  const row = db.prepare('SELECT value_json FROM app_kv WHERE key = ?').get('risk_config') as
    | { value_json: string }
    | undefined;
  if (!row) return DEFAULT_RISK_CONFIG;
  try {
    return { ...DEFAULT_RISK_CONFIG, ...JSON.parse(row.value_json) };
  } catch {
    return DEFAULT_RISK_CONFIG;
  }
}

export function saveRiskConfig(config: RiskConfig): void {
  db.prepare(
    'INSERT INTO app_kv (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at'
  ).run('risk_config', JSON.stringify(config), new Date().toISOString());
}

export function getAppSettings(): AppSettings {
  const row = db.prepare('SELECT value_json FROM app_kv WHERE key = ?').get('app_settings') as
    | { value_json: string }
    | undefined;
  if (!row) return DEFAULT_APP_SETTINGS;
  try {
    return { ...DEFAULT_APP_SETTINGS, ...JSON.parse(row.value_json) };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function saveAppSettings(settings: AppSettings): void {
  db.prepare(
    'INSERT INTO app_kv (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at'
  ).run('app_settings', JSON.stringify(settings), new Date().toISOString());
}

export function appendAuditTrail(
  userEmail: string,
  userRole: UserRole | string,
  aksi: string,
  entitas: string,
  detail: string
): void {
  const id = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  db.prepare(
    'INSERT INTO audit_trail (id, waktu, user_email, user_role, aksi, entitas, detail) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, new Date().toISOString(), userEmail, userRole, aksi, entitas, detail);
}

export function listAuditTrail(limit = 100) {
  return db
    .prepare('SELECT id, waktu, user_email, user_role, aksi, entitas, detail FROM audit_trail ORDER BY waktu DESC LIMIT ?')
    .all(limit);
}

export function getOfficialRupPackages(tahun?: number): RupPackage[] {
  const rows = tahun
    ? (db.prepare('SELECT payload_json FROM rup_packages WHERE tahun_anggaran = ? ORDER BY pagu_anggaran DESC').all(tahun) as {
        payload_json: string;
      }[])
    : (db.prepare('SELECT payload_json FROM rup_packages ORDER BY tahun_anggaran DESC, pagu_anggaran DESC').all() as {
        payload_json: string;
      }[]);
  return rows.map((r) => JSON.parse(r.payload_json) as RupPackage);
}

export function upsertOfficialRupPackages(packages: RupPackage[]): { inserted: number; updated: number } {
  let inserted = 0;
  let updated = 0;
  const checkStmt = db.prepare('SELECT id FROM rup_packages WHERE tahun_anggaran = ? AND id_rup = ?');
  const upsertStmt = db.prepare(`
    INSERT INTO rup_packages (id, id_rup, tahun_anggaran, nama_opd, nama_paket, pagu_anggaran, metode_pengadaan, jenis_pengadaan, kategori_pengadaan, payload_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(tahun_anggaran, id_rup) DO UPDATE SET
      nama_opd = excluded.nama_opd,
      nama_paket = excluded.nama_paket,
      pagu_anggaran = excluded.pagu_anggaran,
      metode_pengadaan = excluded.metode_pengadaan,
      jenis_pengadaan = excluded.jenis_pengadaan,
      kategori_pengadaan = excluded.kategori_pengadaan,
      payload_json = excluded.payload_json,
      updated_at = excluded.updated_at
  `);

  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    for (const p of packages) {
      const existing = checkStmt.get(p.tahunAnggaran, p.idRup);
      if (existing) updated++;
      else inserted++;
      upsertStmt.run(
        p.id,
        p.idRup,
        p.tahunAnggaran,
        p.namaOpd,
        p.namaPaket,
        p.paguAnggaran,
        p.metodePengadaan,
        p.jenisPengadaan,
        p.kategoriPengadaan,
        JSON.stringify({ ...p, isSimulasi: false }),
        now
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return { inserted, updated };
}

export function saveRupSnapshot(tahun: number, sumber: string, packages: RupPackage[]): string {
  const id = `snap_${tahun}_${Date.now()}`;
  const totalPagu = packages.reduce((s, p) => s + p.paguAnggaran, 0);
  db.prepare(
    'INSERT INTO rup_snapshots (id, tahun_anggaran, sumber, total_paket, total_pagu, created_at, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, tahun, sumber, packages.length, totalPagu, new Date().toISOString(), JSON.stringify(packages));
  return id;
}

export function insertRupChanges(changes: RupChangeRecord[]): void {
  if (changes.length === 0) return;
  const stmt = db.prepare(
    'INSERT INTO rup_changes (id, snapshot_id, tanggal_terdeteksi, tahun_anggaran, id_rup, payload_json) VALUES (?, ?, ?, ?, ?, ?)'
  );
  db.exec('BEGIN');
  try {
    for (const c of changes) {
      stmt.run(c.id, c.snapshotId, c.tanggalTerdeteksi, c.tahunAnggaran, c.idRup, JSON.stringify(c));
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function listRupChanges(tahun?: number): RupChangeRecord[] {
  const rows = tahun
    ? (db.prepare('SELECT payload_json FROM rup_changes WHERE tahun_anggaran = ? ORDER BY tanggal_terdeteksi DESC').all(tahun) as {
        payload_json: string;
      }[])
    : (db.prepare('SELECT payload_json FROM rup_changes ORDER BY tanggal_terdeteksi DESC').all() as {
        payload_json: string;
      }[]);
  return rows.map((r) => JSON.parse(r.payload_json) as RupChangeRecord);
}

export function listSyncLogs(): SyncLogEntry[] {
  const rows = db.prepare('SELECT payload_json FROM sync_logs ORDER BY waktu_sync DESC LIMIT 50').all() as {
    payload_json: string;
  }[];
  return rows.map((r) => JSON.parse(r.payload_json) as SyncLogEntry);
}

export function insertSyncLog(entry: SyncLogEntry): void {
  db.prepare('INSERT INTO sync_logs (id, waktu_sync, payload_json) VALUES (?, ?, ?)').run(
    entry.id,
    entry.waktuSync,
    JSON.stringify(entry)
  );
}

export function listOfficialExecutionRecords(tahun?: number): ExecutionRecord[] {
  const rows = tahun
    ? (db.prepare('SELECT payload_json FROM execution_records WHERE tahun_anggaran = ? ORDER BY updated_at DESC').all(tahun) as {
        payload_json: string;
      }[])
    : (db.prepare('SELECT payload_json FROM execution_records ORDER BY updated_at DESC').all() as {
        payload_json: string;
      }[]);
  return rows.map((r) => JSON.parse(r.payload_json) as ExecutionRecord);
}

export function upsertExecutionRecord(rec: ExecutionRecord): void {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO execution_records (id, id_rup, tahun_anggaran, nama_opd, payload_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(tahun_anggaran, id_rup) DO UPDATE SET
      nama_opd = excluded.nama_opd,
      payload_json = excluded.payload_json,
      updated_at = excluded.updated_at
  `).run(rec.id, rec.idRup, rec.tahunAnggaran, rec.namaOpd, JSON.stringify({ ...rec, isSimulasi: false }), now);
}

export function listOfficialPokir(tahun?: number): PokirProposal[] {
  const rows = tahun
    ? (db.prepare('SELECT payload_json FROM pokir_proposals WHERE tahun_anggaran = ? ORDER BY updated_at DESC').all(tahun) as {
        payload_json: string;
      }[])
    : (db.prepare('SELECT payload_json FROM pokir_proposals ORDER BY updated_at DESC').all() as {
        payload_json: string;
      }[]);
  return rows.map((r) => JSON.parse(r.payload_json) as PokirProposal);
}

export function upsertPokirProposals(list: PokirProposal[]): void {
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO pokir_proposals (id, id_pokir, tahun_anggaran, nama_opd_pengampu, payload_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(tahun_anggaran, id_pokir) DO UPDATE SET
      nama_opd_pengampu = excluded.nama_opd_pengampu,
      payload_json = excluded.payload_json,
      updated_at = excluded.updated_at
  `);
  db.exec('BEGIN');
  try {
    for (const p of list) {
      stmt.run(p.id, p.idPokir, p.tahunAnggaran, p.namaOpdPengampu, JSON.stringify({ ...p, isSimulasi: false }), now);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function listOfficialFindings(opdFilter?: string): AuditFinding[] {
  const rows = opdFilter
    ? (db.prepare('SELECT payload_json FROM audit_findings WHERE nama_opd = ? ORDER BY updated_at DESC').all(opdFilter) as {
        payload_json: string;
      }[])
    : (db.prepare('SELECT payload_json FROM audit_findings ORDER BY updated_at DESC').all() as {
        payload_json: string;
      }[]);
  return rows.map((r) => JSON.parse(r.payload_json) as AuditFinding);
}

export function upsertAuditFinding(finding: AuditFinding): void {
  db.prepare(`
    INSERT INTO audit_findings (id, nomor_temuan, tahun_anggaran, nama_opd, status_tindak_lanjut, payload_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      status_tindak_lanjut = excluded.status_tindak_lanjut,
      payload_json = excluded.payload_json,
      updated_at = excluded.updated_at
  `).run(
    finding.id,
    finding.nomorTemuan,
    finding.tahunAnggaran,
    finding.namaOpd,
    finding.statusTindakLanjut,
    JSON.stringify({ ...finding, isSimulasi: false }),
    finding.updatedAt
  );
}

export function listOpdNotes(namaOpd?: string): OpdNote[] {
  const rows = namaOpd
    ? (db.prepare('SELECT payload_json FROM opd_notes WHERE nama_opd = ? ORDER BY created_at DESC').all(namaOpd) as {
        payload_json: string;
      }[])
    : (db.prepare('SELECT payload_json FROM opd_notes ORDER BY created_at DESC').all() as {
        payload_json: string;
      }[]);
  return rows.map((r) => JSON.parse(r.payload_json) as OpdNote);
}

export function insertOpdNote(note: OpdNote): void {
  db.prepare('INSERT INTO opd_notes (id, nama_opd, tahun_anggaran, payload_json, created_at) VALUES (?, ?, ?, ?, ?)').run(
    note.id,
    note.namaOpd,
    note.tahunAnggaran,
    JSON.stringify(note),
    note.createdAt
  );
}

export function listUsers(): UserAccount[] {
  const rows = db
    .prepare('SELECT id, email, nama, role, nama_opd, aktif, created_at FROM users ORDER BY created_at DESC')
    .all() as {
    id: string;
    email: string;
    nama: string;
    role: UserRole;
    nama_opd: string | null;
    aktif: number;
    created_at: string;
  }[];
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    nama: r.nama,
    role: r.role,
    namaOpd: r.nama_opd ?? undefined,
    aktif: Boolean(r.aktif),
    createdAt: r.created_at,
  }));
}

export function countSuperAdmins(): number {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'SUPER_ADMIN' AND aktif = 1").get() as {
    cnt: number;
  };
  return row.cnt;
}

export function exportFullBackup() {
  return {
    exportedAt: new Date().toISOString(),
    app: 'SI-MONPBJ Kabupaten Karawang',
    rupPackages: getOfficialRupPackages(),
    executionRecords: listOfficialExecutionRecords(),
    pokirProposals: listOfficialPokir(),
    auditFindings: listOfficialFindings(),
    opdNotes: listOpdNotes(),
    rupChanges: listRupChanges(),
    syncLogs: listSyncLogs(),
    riskConfig: getRiskConfig(),
    appSettings: getAppSettings(),
  };
}
