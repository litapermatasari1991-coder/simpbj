import React, { useEffect, useState } from 'react';
import { Lock, Save, UserPlus } from 'lucide-react';
import { formatDateTime } from '../shared/formatters.ts';
import type { AppSettings, UserAccount, UserRole } from '../shared/types.ts';

interface UserSettingsViewProps {
  settings: AppSettings;
  userRole: UserRole;
  authToken: string | null;
  opdNames: string[];
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onOpenLogin: () => void;
}

interface AuditEntry {
  id: string;
  waktu: string;
  user_email: string;
  user_role: string;
  aksi: string;
  entitas: string;
  detail: string;
}

const ROLE_DESCRIPTIONS: { role: UserRole; label: string; desc: string }[] = [
  { role: 'SUPER_ADMIN', label: 'Super Admin', desc: 'Mengelola seluruh sistem, pengguna, integrasi data SiRUP, kop laporan, dan parameter risiko.' },
  { role: 'INSPEKTUR', label: 'Inspektur & Pimpinan', desc: 'Melihat dashboard seluruh OPD, analisis risiko, ringkasan pengawasan, dan mengunduh laporan.' },
  { role: 'AUDITOR_APIP', label: 'Auditor / APIP', desc: 'Mengakses data pengadaan, analisis risiko, mencatat temuan/rekomendasi, dan memverifikasi tindak lanjut.' },
  { role: 'PERANGKAT_DAERAH', label: 'Perangkat Daerah', desc: 'Mengakses data OPD masing-masing, memberi klarifikasi, mengunggah bukti, dan menyampaikan tindak lanjut.' },
  { role: 'PUBLIK', label: 'Pengguna Publik', desc: 'Hanya mengakses informasi RUP terbuka; tidak dapat mengakses catatan audit internal atau dokumen rahasia.' },
];

export const UserSettingsView: React.FC<UserSettingsViewProps> = ({
  settings,
  userRole,
  authToken,
  opdNames,
  onSaveSettings,
  onOpenLogin,
}) => {
  const [draftSettings, setDraftSettings] = useState<AppSettings>(settings);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [newUser, setNewUser] = useState({
    email: '',
    nama: '',
    role: 'AUDITOR_APIP' as UserRole,
    namaOpd: '',
    password: '',
  });
  const [statusMsg, setStatusMsg] = useState('');

  const isSuperAdmin = userRole === 'SUPER_ADMIN' && Boolean(authToken);
  const canSeeAudit = ['SUPER_ADMIN', 'INSPEKTUR'].includes(userRole) && Boolean(authToken);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  const loadAdminData = async () => {
    if (!authToken) return;
    if (userRole === 'SUPER_ADMIN') {
      const res = await fetch('/api/users', { headers: { Authorization: `Bearer ${authToken}` } });
      if (res.ok) {
        const d = (await res.json()) as { users: UserAccount[] };
        setUsers(d.users);
      }
    }
    if (['SUPER_ADMIN', 'INSPEKTUR'].includes(userRole)) {
      const res = await fetch('/api/audit-trail', { headers: { Authorization: `Bearer ${authToken}` } });
      if (res.ok) {
        const d = (await res.json()) as { items: AuditEntry[] };
        setAuditLogs(d.items);
      }
    }
  };

  useEffect(() => {
    loadAdminData();
  }, [authToken, userRole]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setStatusMsg('');
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(newUser),
    });
    const d = (await res.json()) as { error?: string };
    if (!res.ok) {
      setStatusMsg(d.error || 'Gagal menambah pengguna.');
      return;
    }
    setNewUser({ email: '', nama: '', role: 'AUDITOR_APIP', namaOpd: '', password: '' });
    setStatusMsg('Pengguna baru berhasil ditambahkan.');
    await loadAdminData();
  };

  const handleToggleUser = async (u: UserAccount) => {
    if (!authToken) return;
    await fetch(`/api/users/${u.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ aktif: !u.aktif }),
    });
    await loadAdminData();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings(draftSettings);
    setStatusMsg('Konfigurasi instansi & kop laporan berhasil disimpan.');
  };

  return (
    <div className="space-y-6">
      {/* Matriks Hak Akses */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Matriks Hak Akses Berbasis Peran (RBAC)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Peran aktif saat ini: <strong className="text-blue-600 dark:text-blue-400">{userRole}</strong>
            </p>
          </div>
          {!authToken && (
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Lock className="h-3.5 w-3.5" />
              Masuk / Aktivasi Super Admin
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {ROLE_DESCRIPTIONS.map((r) => (
            <div
              key={r.role}
              className={`rounded-lg border p-3.5 text-xs ${
                userRole === r.role
                  ? 'border-blue-600 bg-blue-50/50 dark:border-blue-500 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="font-semibold text-slate-900 dark:text-white">{r.label}</div>
              <p className="mt-1 text-slate-600 dark:text-slate-300">{r.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Manajemen Pengguna (Super Admin Only) */}
      {isSuperAdmin && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Manajemen Akun Pengguna</h3>

          <form onSubmit={handleCreateUser} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="email"
              required
              aria-label="Email Pengguna Baru"
              placeholder="Email instansi"
              value={newUser.email}
              onChange={(e) => setNewUser((u) => ({ ...u, email: e.target.value }))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              required
              aria-label="Nama Pengguna Baru"
              placeholder="Nama lengkap"
              value={newUser.nama}
              onChange={(e) => setNewUser((u) => ({ ...u, nama: e.target.value }))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <select
              aria-label="Peran Pengguna Baru"
              value={newUser.role}
              onChange={(e) => setNewUser((u) => ({ ...u, role: e.target.value as UserRole }))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="INSPEKTUR">Inspektur / Pimpinan</option>
              <option value="AUDITOR_APIP">Auditor / APIP</option>
              <option value="PERANGKAT_DAERAH">Perangkat Daerah</option>
              <option value="SUPER_ADMIN">Super Admin</option>
            </select>
            {newUser.role === 'PERANGKAT_DAERAH' ? (
              <select
                aria-label="OPD Pengguna"
                value={newUser.namaOpd}
                onChange={(e) => setNewUser((u) => ({ ...u, namaOpd: e.target.value }))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">Pilih OPD...</option>
                {opdNames.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            ) : (
              <input
                type="password"
                required
                minLength={8}
                aria-label="Kata Sandi Pengguna Baru"
                placeholder="Sandi min. 8 karakter"
                value={newUser.password}
                onChange={(e) => setNewUser((u) => ({ ...u, password: e.target.value }))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            )}
            <div className="flex gap-2">
              {newUser.role === 'PERANGKAT_DAERAH' && (
                <input
                  type="password"
                  required
                  minLength={8}
                  aria-label="Kata Sandi Pengguna OPD"
                  placeholder="Sandi min. 8"
                  value={newUser.password}
                  onChange={(e) => setNewUser((u) => ({ ...u, password: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              )}
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Tambah
              </button>
            </div>
          </form>

          {statusMsg && <p className="text-xs font-medium text-blue-600 dark:text-blue-400">{statusMsg}</p>}

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-3">Nama &amp; Email</th>
                  <th className="py-2 pr-3">Peran</th>
                  <th className="py-2 pr-3">Perangkat Daerah</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900 dark:text-white">{u.nama}</div>
                      <div className="font-mono text-[11px] text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px]">{u.role}</td>
                    <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{u.namaOpd || '-'}</td>
                    <td className="py-2.5 pr-3">{u.aktif ? 'Aktif' : 'Nonaktif'}</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleUser(u)}
                        className="rounded border border-slate-300 px-2.5 py-1 text-[11px] hover:bg-slate-50 dark:border-slate-700"
                      >
                        {u.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Konfigurasi Kop Instansi */}
      <form onSubmit={handleSaveSettings} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Konfigurasi Kop Instansi &amp; Logo Resmi
          </h3>
          {isSuperAdmin && (
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Save className="h-3.5 w-3.5" />
              Simpan Kop Instansi
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="cfg-pemda" className="block text-xs font-medium">Nama Pemerintah Daerah</label>
            <input
              id="cfg-pemda"
              disabled={!isSuperAdmin}
              value={draftSettings.namaPemda}
              onChange={(e) => setDraftSettings((s) => ({ ...s, namaPemda: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:disabled:bg-slate-800"
            />
          </div>
          <div>
            <label htmlFor="cfg-inst" className="block text-xs font-medium">Nama Instansi Pengawas</label>
            <input
              id="cfg-inst"
              disabled={!isSuperAdmin}
              value={draftSettings.namaInstansi}
              onChange={(e) => setDraftSettings((s) => ({ ...s, namaInstansi: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:disabled:bg-slate-800"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="cfg-alamat" className="block text-xs font-medium">Alamat Instansi</label>
            <input
              id="cfg-alamat"
              disabled={!isSuperAdmin}
              value={draftSettings.alamatInstansi}
              onChange={(e) => setDraftSettings((s) => ({ ...s, alamatInstansi: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:disabled:bg-slate-800"
            />
          </div>
          <div>
            <label htmlFor="cfg-inspektur" className="block text-xs font-medium">Nama Penandatangan Laporan (Inspektur)</label>
            <input
              id="cfg-inspektur"
              disabled={!isSuperAdmin}
              value={draftSettings.namaInspektur}
              onChange={(e) => setDraftSettings((s) => ({ ...s, namaInspektur: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:disabled:bg-slate-800"
            />
          </div>
          <div>
            <label htmlFor="cfg-nip" className="block text-xs font-medium">NIP Penandatangan</label>
            <input
              id="cfg-nip"
              disabled={!isSuperAdmin}
              value={draftSettings.nipInspektur}
              onChange={(e) => setDraftSettings((s) => ({ ...s, nipInspektur: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:disabled:bg-slate-800"
            />
          </div>
        </div>
      </form>

      {/* Audit Trail */}
      {canSeeAudit && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Jejak Audit Aktivitas Sistem (Audit Trail)</h3>
          <div className="mt-3 max-h-72 overflow-y-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-3">Waktu</th>
                  <th className="py-2 pr-3">Pengguna</th>
                  <th className="py-2 pr-3">Aksi</th>
                  <th className="py-2">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 pr-3 tabular-nums text-slate-500">{formatDateTime(a.waktu)}</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">{a.user_email} ({a.user_role})</td>
                    <td className="py-2 pr-3 font-mono text-[11px] font-semibold">{a.aksi}</td>
                    <td className="py-2 text-slate-600 dark:text-slate-300">{a.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
