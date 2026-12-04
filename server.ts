import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  appendAuditTrail,
  db,
  exportFullBackup,
  getAppSettings,
  getOfficialRupPackages,
  getRiskConfig,
  insertOpdNote,
  insertRupChanges,
  insertSyncLog,
  listAuditTrail,
  listOfficialExecutionRecords,
  listOfficialFindings,
  listOfficialPokir,
  listOpdNotes,
  listRupChanges,
  listSyncLogs,
  listUsers,
  saveAppSettings,
  saveRiskConfig,
  saveRupSnapshot,
  upsertAuditFinding,
  upsertExecutionRecord,
  upsertOfficialRupPackages,
  upsertPokirProposals,
} from './server/db.ts';
import {
  attachOptionalUser,
  claimFirstSuperAdmin,
  hashPassword,
  isBootstrapAvailable,
  issueToken,
  requireAuth,
  requireRole,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { runSirupSync } from './server/sirupSync.ts';
import { runAiProcurementAnalysis } from './server/aiAnalyst.ts';
import { computeRupDiff, parseAndDeduplicateRupRows } from './src/shared/riskEngine.ts';
import type {
  AppSettings,
  AuditFinding,
  DataMode,
  ExecutionRecord,
  OpdNote,
  PokirProposal,
  RiskConfig,
  UserRole,
} from './src/shared/types.ts';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '15mb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(attachOptionalUser);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'SI-MONPBJ', timestamp: new Date().toISOString() });
});

// === AUTH & RBAC ===
app.get('/api/auth/status', (req: AuthenticatedRequest, res) => {
  res.json({
    authenticated: Boolean(req.user),
    user: req.user ?? null,
    bootstrapAvailable: isBootstrapAvailable(),
    envPasscodeConfigured: Boolean(process.env.ADMIN_PASSCODE?.trim()),
  });
});

app.post('/api/auth/claim-admin', (req, res) => {
  try {
    const { email, nama, password } = req.body as { email?: string; nama?: string; password?: string };
    if (!email || !nama || !password) {
      res.status(400).json({ error: 'Email, nama lengkap, dan kata sandi wajib diisi.' });
      return;
    }
    const user = claimFirstSuperAdmin(email, nama, password);
    const token = issueToken(user);
    appendAuditTrail(user.email, user.role, 'CLAIM_SUPER_ADMIN', 'users', 'Aktivasi akun Super Admin awal.');
    res.status(201).json({ token, user });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal aktivasi Super Admin.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
    return;
  }

  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode && password === envPasscode) {
    const adminUser = {
      id: 'usr_env_super_admin',
      email: email.toLowerCase().trim(),
      nama: 'Super Admin Inspektorat',
      role: 'SUPER_ADMIN' as UserRole,
      namaOpd: 'Inspektorat Daerah Kabupaten Karawang',
    };
    const token = issueToken(adminUser);
    appendAuditTrail(adminUser.email, adminUser.role, 'LOGIN_ENV_PASSCODE', 'auth', 'Login Super Admin via passcode server.');
    res.json({ token, user: adminUser });
    return;
  }

  const row = db
    .prepare('SELECT id, email, nama, role, nama_opd, password_hash, password_salt, aktif FROM users WHERE email = ?')
    .get(email.toLowerCase().trim()) as
    | {
        id: string;
        email: string;
        nama: string;
        role: UserRole;
        nama_opd: string | null;
        password_hash: string;
        password_salt: string;
        aktif: number;
      }
    | undefined;

  if (!row || !row.aktif || !verifyPassword(password, row.password_hash, row.password_salt)) {
    res.status(401).json({ error: 'Email atau kata sandi tidak sesuai, atau akun dinonaktifkan.' });
    return;
  }

  const user = {
    id: row.id,
    email: row.email,
    nama: row.nama,
    role: row.role,
    namaOpd: row.nama_opd ?? undefined,
  };
  const token = issueToken(user);
  appendAuditTrail(user.email, user.role, 'LOGIN', 'auth', 'Login pengguna berhasil.');
  res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

// === USER MANAGEMENT (SUPER_ADMIN ONLY) ===
app.get('/api/users', requireRole(['SUPER_ADMIN']), (_req, res) => {
  res.json({ users: listUsers() });
});

app.post('/api/users', requireRole(['SUPER_ADMIN']), (req: AuthenticatedRequest, res) => {
  const { email, nama, role, namaOpd, password } = req.body as {
    email?: string;
    nama?: string;
    role?: UserRole;
    namaOpd?: string;
    password?: string;
  };
  if (!email || !nama || !role || !password || password.length < 8) {
    res.status(400).json({ error: 'Lengkapi email, nama, peran, dan kata sandi minimal 8 karakter.' });
    return;
  }
  const id = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const { hash, salt } = hashPassword(password);
  try {
    db.prepare(
      'INSERT INTO users (id, email, nama, role, nama_opd, password_hash, password_salt, aktif, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)'
    ).run(id, email.toLowerCase().trim(), nama.trim(), role, namaOpd?.trim() || null, hash, salt, new Date().toISOString());
    appendAuditTrail(req.user!.email, req.user!.role, 'CREATE_USER', 'users', `Menambah pengguna ${email} (${role})`);
    res.status(201).json({ id, email, nama, role, namaOpd, aktif: true });
  } catch {
    res.status(409).json({ error: 'Email pengguna sudah terdaftar.' });
  }
});

app.patch('/api/users/:id', requireRole(['SUPER_ADMIN']), (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { role, aktif, namaOpd } = req.body as { role?: UserRole; aktif?: boolean; namaOpd?: string };
  const existing = db.prepare('SELECT id, email, role, aktif, nama_opd FROM users WHERE id = ?').get(id) as
    | { id: string; email: string; role: UserRole; aktif: number; nama_opd: string | null }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    return;
  }
  const nextRole = role ?? existing.role;
  const nextAktif = aktif === undefined ? existing.aktif : aktif ? 1 : 0;
  const nextOpd = namaOpd === undefined ? existing.nama_opd : namaOpd;
  db.prepare('UPDATE users SET role = ?, aktif = ?, nama_opd = ? WHERE id = ?').run(nextRole, nextAktif, nextOpd, id);
  appendAuditTrail(req.user!.email, req.user!.role, 'UPDATE_USER', 'users', `Mengubah akses ${existing.email}`);
  res.json({ ok: true });
});

// === SETTINGS & RISK CONFIG ===
app.get('/api/settings', (_req, res) => {
  res.json({ settings: getAppSettings() });
});

app.put('/api/settings', requireRole(['SUPER_ADMIN']), (req: AuthenticatedRequest, res) => {
  const body = req.body as Partial<AppSettings>;
  const current = getAppSettings();
  const updated: AppSettings = { ...current, ...body };
  saveAppSettings(updated);
  appendAuditTrail(req.user!.email, req.user!.role, 'UPDATE_SETTINGS', 'app_settings', 'Memperbarui konfigurasi instansi & kop laporan.');
  res.json({ settings: updated });
});

app.get('/api/risk-config', (_req, res) => {
  res.json({ config: getRiskConfig() });
});

app.put('/api/risk-config', requireRole(['SUPER_ADMIN', 'INSPEKTUR', 'AUDITOR_APIP']), (req: AuthenticatedRequest, res) => {
  const current = getRiskConfig();
  const nextConfig: RiskConfig = { ...current, ...(req.body as Partial<RiskConfig>) };
  saveRiskConfig(nextConfig);
  appendAuditTrail(req.user!.email, req.user!.role, 'UPDATE_RISK_CONFIG', 'risk_config', 'Memperbarui parameter batas metode & bobot EWS.');
  res.json({ config: nextConfig });
});

// === OFFICIAL RUP DATA (SQL-PAGINATED & FILTERED) ===
app.get('/api/rup', (req, res) => {
  const tahun = req.query.tahun ? Number(req.query.tahun) : undefined;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const opd = typeof req.query.opd === 'string' ? req.query.opd.trim() : '';
  const metode = typeof req.query.metode === 'string' ? req.query.metode.trim() : '';
  const jenis = typeof req.query.jenis === 'string' ? req.query.jenis.trim() : '';
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize) || 50));

  let list = getOfficialRupPackages(tahun);
  if (opd) list = list.filter((p) => p.namaOpd === opd);
  if (metode) list = list.filter((p) => p.metodePengadaan === metode);
  if (jenis) list = list.filter((p) => p.jenisPengadaan === jenis);
  if (search) {
    list = list.filter(
      (p) =>
        p.idRup.toLowerCase().includes(search) ||
        p.namaPaket.toLowerCase().includes(search) ||
        p.namaOpd.toLowerCase().includes(search)
    );
  }
  const total = list.length;
  const start = (page - 1) * pageSize;
  const items = list.slice(start, start + pageSize);
  res.json({ items, total, page, pageSize, allCount: getOfficialRupPackages().length });
});

app.get('/api/rup/all', (req, res) => {
  const tahun = req.query.tahun ? Number(req.query.tahun) : undefined;
  res.json({ items: getOfficialRupPackages(tahun) });
});

// === SIRUP SYNC & IMPORT ===
app.get('/api/sync-logs', (_req, res) => {
  res.json({ logs: listSyncLogs() });
});

app.post('/api/sirup/sync', requireRole(['SUPER_ADMIN', 'AUDITOR_APIP', 'INSPEKTUR']), async (req: AuthenticatedRequest, res) => {
  const { tahunAnggaran, customIsbUrl } = req.body as { tahunAnggaran?: number; customIsbUrl?: string };
  const tahun = Number(tahunAnggaran) || 2027;
  const result = await runSirupSync(tahun, 'MANUAL', customIsbUrl);
  appendAuditTrail(
    req.user!.email,
    req.user!.role,
    'SYNC_SIRUP',
    'sirup_d98',
    `Sync TA ${tahun}: ${result.log.status} - ${result.log.pesan}`
  );
  res.json(result);
});

app.post('/api/import/rup', requireRole(['SUPER_ADMIN', 'AUDITOR_APIP']), (req: AuthenticatedRequest, res) => {
  const { rows, tahunDefault, namaFile } = req.body as {
    rows?: Record<string, unknown>[];
    tahunDefault?: number;
    namaFile?: string;
  };
  if (!Array.isArray(rows) || rows.length === 0) {
    res.status(400).json({ error: 'Data baris impor tidak boleh kosong.' });
    return;
  }
  const tahun = Number(tahunDefault) || 2027;
  const sumber = `Impor ${namaFile || 'File SiRUP'} (${req.user!.nama})`;
  const { packages, duplicatesSkipped, invalidRows } = parseAndDeduplicateRupRows(rows, tahun, sumber);
  if (packages.length === 0) {
    res.status(400).json({ error: 'Tidak ada baris valid dengan kolom ID RUP dan Nama Paket yang terbaca.' });
    return;
  }

  const now = new Date().toISOString();
  const yearsInBatch = Array.from(new Set(packages.map((p) => p.tahunAnggaran)));
  let totalChanges = 0;
  for (const yr of yearsInBatch) {
    const yrPkgs = packages.filter((p) => p.tahunAnggaran === yr);
    const oldYr = getOfficialRupPackages(yr);
    const snapId = saveRupSnapshot(yr, sumber, yrPkgs);
    const diffs = computeRupDiff(oldYr, yrPkgs, snapId, now, false);
    insertRupChanges(diffs);
    totalChanges += diffs.length;
  }

  const { inserted, updated } = upsertOfficialRupPackages(packages);
  const log = {
    id: `sync_imp_${Date.now()}`,
    waktuSync: now,
    sumber,
    mode: 'IMPOR_FILE' as const,
    status: 'BERHASIL' as const,
    jumlahDiproses: packages.length,
    jumlahBaru: inserted,
    jumlahDiperbarui: updated,
    jumlahDuplikatDilewati: duplicatesSkipped,
    pesan: `Impor berhasil (${packages.length} paket valid, ${duplicatesSkipped} duplikat dilewati, ${invalidRows} baris tidak lengkap, ${totalChanges} perubahan tercatat).`,
  };
  insertSyncLog(log);
  appendAuditTrail(req.user!.email, req.user!.role, 'IMPORT_RUP', 'rup_packages', log.pesan);
  res.json({ log, inserted, updated, duplicatesSkipped, invalidRows, totalChanges });
});

// === CHANGES, EXECUTION, POKIR ===
app.get('/api/changes', (req, res) => {
  const tahun = req.query.tahun ? Number(req.query.tahun) : undefined;
  res.json({ items: listRupChanges(tahun) });
});

app.get('/api/execution', (req, res) => {
  const tahun = req.query.tahun ? Number(req.query.tahun) : undefined;
  res.json({ items: listOfficialExecutionRecords(tahun) });
});

app.post('/api/execution', requireRole(['SUPER_ADMIN', 'AUDITOR_APIP', 'PERANGKAT_DAERAH']), (req: AuthenticatedRequest, res) => {
  const body = req.body as ExecutionRecord;
  if (!body.idRup || !body.tahunAnggaran || !body.namaOpd) {
    res.status(400).json({ error: 'ID RUP, Tahun Anggaran, dan Perangkat Daerah wajib diisi.' });
    return;
  }
  if (req.user!.role === 'PERANGKAT_DAERAH' && req.user!.namaOpd && body.namaOpd !== req.user!.namaOpd) {
    res.status(403).json({ error: 'Perangkat Daerah hanya dapat memperbarui data pelaksanaannya sendiri.' });
    return;
  }
  const rec: ExecutionRecord = {
    ...body,
    id: body.id || `exec_${body.tahunAnggaran}_${body.idRup}`,
    deviasiProgres: Number(((body.progresFisik || 0) - (body.progresKeuangan || 0)).toFixed(2)),
    updatedAt: new Date().toISOString(),
    isSimulasi: false,
  };
  upsertExecutionRecord(rec);
  appendAuditTrail(req.user!.email, req.user!.role, 'UPSERT_EXECUTION', 'execution_records', `ID RUP ${rec.idRup}`);
  res.json({ item: rec });
});

app.get('/api/pokir', (req, res) => {
  const tahun = req.query.tahun ? Number(req.query.tahun) : undefined;
  res.json({ items: listOfficialPokir(tahun) });
});

app.post('/api/pokir', requireRole(['SUPER_ADMIN', 'AUDITOR_APIP']), (req: AuthenticatedRequest, res) => {
  const { items } = req.body as { items?: PokirProposal[] };
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'Daftar usulan Pokir wajib disediakan.' });
    return;
  }
  const normalized = items.map((p, idx) => ({
    ...p,
    id: p.id || `pokir_${p.tahunAnggaran || 2027}_${p.idPokir || idx}_${Date.now()}`,
    isSimulasi: false,
  }));
  upsertPokirProposals(normalized);
  appendAuditTrail(req.user!.email, req.user!.role, 'UPSERT_POKIR', 'pokir_proposals', `${normalized.length} usulan Pokir`);
  res.json({ count: normalized.length });
});

// === CONFIDENTIAL AUDIT FINDINGS & OPD NOTES (NO PUBLIC ACCESS) ===
app.get('/api/findings', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'PUBLIK') {
    res.status(403).json({ error: 'Akses publik tidak diperbolehkan melihat temuan audit internal.' });
    return;
  }
  const opdScope = req.user!.role === 'PERANGKAT_DAERAH' ? req.user!.namaOpd : undefined;
  res.json({ items: listOfficialFindings(opdScope) });
});

app.post('/api/findings', requireRole(['SUPER_ADMIN', 'AUDITOR_APIP', 'INSPEKTUR']), (req: AuthenticatedRequest, res) => {
  const body = req.body as AuditFinding;
  if (!body.nomorTemuan || !body.namaOpd || !body.uraianPermasalahan) {
    res.status(400).json({ error: 'Nomor temuan, Perangkat Daerah, dan uraian permasalahan wajib diisi.' });
    return;
  }
  const now = new Date().toISOString();
  const finding: AuditFinding = {
    ...body,
    id: body.id || `fnd_${Date.now()}`,
    dokumenPendukung: Array.isArray(body.dokumenPendukung) ? body.dokumenPendukung : [],
    riwayatStatus: Array.isArray(body.riwayatStatus)
      ? body.riwayatStatus
      : [
          {
            tanggal: now.slice(0, 10),
            statusSebelumnya: 'Baru',
            statusBaru: body.statusTindakLanjut || 'Belum ditindaklanjuti',
            oleh: req.user!.nama,
            catatan: 'Pencatatan awal temuan pengawasan.',
          },
        ],
    createdAt: body.createdAt || now,
    updatedAt: now,
    isSimulasi: false,
  };
  upsertAuditFinding(finding);
  appendAuditTrail(req.user!.email, req.user!.role, 'CREATE_FINDING', 'audit_findings', finding.nomorTemuan);
  res.status(201).json({ item: finding });
});

app.patch('/api/findings/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'PUBLIK') {
    res.status(403).json({ error: 'Pengguna publik tidak dapat mengubah tindak lanjut.' });
    return;
  }
  const { id } = req.params;
  const all = listOfficialFindings();
  const existing = all.find((f) => f.id === id);
  if (!existing) {
    res.status(404).json({ error: 'Temuan tidak ditemukan.' });
    return;
  }
  if (req.user!.role === 'PERANGKAT_DAERAH' && req.user!.namaOpd && existing.namaOpd !== req.user!.namaOpd) {
    res.status(403).json({ error: 'Anda hanya dapat menindaklanjuti temuan milik Perangkat Daerah Anda.' });
    return;
  }
  const { statusTindakLanjut, catatanAuditor, dokumenPendukung, catatanPerubahan } = req.body as Partial<AuditFinding> & {
    catatanPerubahan?: string;
  };
  if (statusTindakLanjut === 'Selesai diverifikasi' && !['SUPER_ADMIN', 'AUDITOR_APIP', 'INSPEKTUR'].includes(req.user!.role)) {
    res.status(403).json({ error: 'Hanya Auditor/APIP atau Inspektur yang dapat memvalidasi status Selesai diverifikasi.' });
    return;
  }
  const now = new Date().toISOString();
  const nextStatus = statusTindakLanjut ?? existing.statusTindakLanjut;
  const nextHistory =
    nextStatus !== existing.statusTindakLanjut
      ? [
          ...existing.riwayatStatus,
          {
            tanggal: now.slice(0, 10),
            statusSebelumnya: existing.statusTindakLanjut,
            statusBaru: nextStatus,
            oleh: req.user!.nama,
            catatan: catatanPerubahan || 'Pembaruan status tindak lanjut.',
          },
        ]
      : existing.riwayatStatus;

  const updated: AuditFinding = {
    ...existing,
    statusTindakLanjut: nextStatus,
    catatanAuditor: catatanAuditor ?? existing.catatanAuditor,
    dokumenPendukung: dokumenPendukung ?? existing.dokumenPendukung,
    riwayatStatus: nextHistory,
    updatedAt: now,
  };
  upsertAuditFinding(updated);
  appendAuditTrail(req.user!.email, req.user!.role, 'UPDATE_FINDING', 'audit_findings', `${updated.nomorTemuan} -> ${nextStatus}`);
  res.json({ item: updated });
});

app.get('/api/opd-notes', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'PUBLIK') {
    res.status(403).json({ error: 'Catatan internal APIP tidak dapat diakses oleh pengguna publik.' });
    return;
  }
  const namaOpd = typeof req.query.namaOpd === 'string' ? req.query.namaOpd : undefined;
  const scopedOpd = req.user!.role === 'PERANGKAT_DAERAH' ? req.user!.namaOpd : namaOpd;
  res.json({ items: listOpdNotes(scopedOpd) });
});

app.post('/api/opd-notes', requireRole(['SUPER_ADMIN', 'AUDITOR_APIP', 'INSPEKTUR', 'PERANGKAT_DAERAH']), (req: AuthenticatedRequest, res) => {
  const { namaOpd, tahunAnggaran, kategori, isiCatatan } = req.body as Partial<OpdNote>;
  if (!namaOpd || !isiCatatan?.trim()) {
    res.status(400).json({ error: 'Nama Perangkat Daerah dan isi catatan wajib diisi.' });
    return;
  }
  if (req.user!.role === 'PERANGKAT_DAERAH' && req.user!.namaOpd && namaOpd !== req.user!.namaOpd) {
    res.status(403).json({ error: 'Hanya dapat mengirim klarifikasi untuk Perangkat Daerah sendiri.' });
    return;
  }
  const note: OpdNote = {
    id: `note_${Date.now()}`,
    namaOpd,
    tahunAnggaran: Number(tahunAnggaran) || 2027,
    penulis: req.user!.nama,
    peranPenulis: req.user!.role,
    kategori: req.user!.role === 'PERANGKAT_DAERAH' ? 'Klarifikasi OPD' : kategori || 'Catatan APIP',
    isiCatatan: isiCatatan.trim(),
    createdAt: new Date().toISOString(),
  };
  insertOpdNote(note);
  appendAuditTrail(req.user!.email, req.user!.role, 'CREATE_OPD_NOTE', 'opd_notes', `${namaOpd}`);
  res.status(201).json({ item: note });
});

// === AUDIT TRAIL & BACKUP ===
app.get('/api/audit-trail', requireRole(['SUPER_ADMIN', 'INSPEKTUR']), (_req, res) => {
  res.json({ items: listAuditTrail(150) });
});

app.get('/api/backup', requireRole(['SUPER_ADMIN']), (req: AuthenticatedRequest, res) => {
  appendAuditTrail(req.user!.email, req.user!.role, 'EXPORT_BACKUP', 'database', 'Mengunduh cadangan penuh basis data SI-MONPBJ.');
  res.json(exportFullBackup());
});

// === GEMINI AI PROCUREMENT ANALYST ===
app.post('/api/ai/analyze', async (req, res) => {
  const { question, mode, tahunAnggaran } = req.body as {
    question?: string;
    mode?: DataMode;
    tahunAnggaran?: number;
  };
  if (!question?.trim()) {
    res.status(400).json({ error: 'Pertanyaan analisis wajib diisi.' });
    return;
  }
  try {
    const result = await runAiProcurementAnalysis(
      question.trim(),
      mode === 'RESMI' ? 'RESMI' : 'SIMULASI',
      tahunAnggaran ? Number(tahunAnggaran) : undefined
    );
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal menjalankan analisis AI Gemini.';
    res.status(502).json({ error: msg });
  }
});

// === VITE / STATIC SERVING ===
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SI-MONPBJ server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
