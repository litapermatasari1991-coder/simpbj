import React, { useState } from 'react';
import { Database, Download, RefreshCw, ShieldAlert, Upload } from 'lucide-react';
import { formatDateTime } from '../shared/formatters.ts';
import { exportToExcel, parseSpreadsheetFile } from '../utils/exportUtils.ts';
import type { DataMode, SyncLogEntry, UserRole } from '../shared/types.ts';

interface DataManagementViewProps {
  syncLogs: SyncLogEntry[];
  officialCount: number;
  selectedYear: number;
  dataMode: DataMode;
  onSwitchDataMode: (mode: DataMode) => void;
  userRole: UserRole;
  authToken: string | null;
  onSyncComplete: () => Promise<void>;
  onOpenLogin: () => void;
}

export const DataManagementView: React.FC<DataManagementViewProps> = ({
  syncLogs,
  officialCount,
  selectedYear,
  dataMode,
  onSwitchDataMode,
  userRole,
  authToken,
  onSyncComplete,
  onOpenLogin,
}) => {
  const [customIsbUrl, setCustomIsbUrl] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'info' | 'warn' | 'error'; text: string } | null>(null);

  const canManage = ['SUPER_ADMIN', 'AUDITOR_APIP', 'INSPEKTUR'].includes(userRole) && Boolean(authToken);
  const lastSync = syncLogs[0];

  const handleManualSync = async () => {
    if (!canManage) {
      onOpenLogin();
      return;
    }
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/sirup/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ tahunAnggaran: selectedYear, customIsbUrl }),
      });
      const data = (await res.json()) as { log?: SyncLogEntry; blockedByCloudflare?: boolean; error?: string };
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Sinkronisasi gagal.' });
      } else if (data.blockedByCloudflare) {
        setFeedback({
          type: 'warn',
          text: data.log?.pesan || 'Akses ke sirup.inaproc.id/sirup/rekap/klpd/D98 dibatasi oleh proteksi Cloudflare (HTTP 403). Gunakan endpoint API ISB LKPP atau impor file Excel/CSV/JSON.',
        });
      } else {
        setFeedback({
          type: data.log?.status === 'BERHASIL' ? 'info' : 'error',
          text: data.log?.pesan || 'Proses sinkronisasi selesai.',
        });
      }
      await onSyncComplete();
    } catch {
      setFeedback({ type: 'error', text: 'Gagal menghubungi endpoint sinkronisasi backend.' });
    } finally {
      setSyncing(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!canManage) {
      onOpenLogin();
      return;
    }
    setImporting(true);
    setFeedback(null);
    try {
      const rows = await parseSpreadsheetFile(file);
      const res = await fetch('/api/import/rup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ rows, tahunDefault: selectedYear, namaFile: file.name }),
      });
      const data = (await res.json()) as { log?: SyncLogEntry; error?: string };
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Gagal mengimpor file SiRUP.' });
      } else {
        setFeedback({ type: 'info', text: data.log?.pesan || 'Impor RUP berhasil.' });
        onSwitchDataMode('RESMI');
        await onSyncComplete();
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Gagal membaca file.' });
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleDownloadTemplate = () => {
    exportToExcel('Template_Impor_SiRUP_D98_Karawang', 'SiRUP_D98', [
      {
        'ID RUP': '5499001',
        'Tahun Anggaran': selectedYear,
        'Perangkat Daerah': 'Dinas Pekerjaan Umum dan Penataan Ruang',
        'Nama Paket': 'Contoh Paket Pemeliharaan Jalan Kabupaten',
        Program: 'Program Penyelenggaraan Jalan',
        Kegiatan: 'Pemeliharaan Rutin Jalan',
        Subkegiatan: 'Pemeliharaan Jalan',
        'Pagu Anggaran': 450000000,
        'Sumber Dana': 'APBD Kab. Karawang',
        'Jenis Pengadaan': 'Pekerjaan Konstruksi',
        'Metode Pemilihan': 'Tender Cepat',
        Lokasi: 'Kecamatan Karawang Barat',
        'Tgl Awal Pemilihan': `${selectedYear}-02-01`,
        'Tgl Akhir Pemilihan': `${selectedYear}-02-20`,
        'Tgl Awal Kontrak': `${selectedYear}-03-01`,
        'Tgl Akhir Kontrak': `${selectedYear}-07-30`,
        'Status Pengumuman': 'Terumumkan',
      },
    ]);
  };

  const handleDownloadBackup = async () => {
    if (!authToken) {
      onOpenLogin();
      return;
    }
    const res = await fetch('/api/backup', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!res.ok) {
      setFeedback({ type: 'error', text: 'Cadangan database penuh hanya dapat diunduh oleh Super Admin.' });
      return;
    }
    const json = await res.json();
    const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Backup_SIMONPBJ_Karawang_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Status Integrasi SiRUP KLPD D98 */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Integrasi Sumber Data SiRUP LKPP (KLPD D98 — Kabupaten Karawang)
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Sumber target: <span className="font-mono">https://sirup.inaproc.id/sirup/rekap/klpd/D98</span> · Paket resmi tersimpan: <strong className="tabular-nums">{officialCount} paket</strong>
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Sinkronisasi terakhir: {lastSync ? `${formatDateTime(lastSync.waktuSync)} (${lastSync.status})` : 'Belum pernah dilakukan'}
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onSwitchDataMode('SIMULASI')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                dataMode === 'SIMULASI' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Mode DATA SIMULASI
            </button>
            <button
              type="button"
              onClick={() => onSwitchDataMode('RESMI')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                dataMode === 'RESMI' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Mode Data Resmi ({officialCount})
            </button>
          </div>
        </div>

        {/* Connector Form */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 md:grid-cols-3 dark:border-slate-800">
          <div className="md:col-span-2">
            <label htmlFor="isb-url" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              URL Endpoint API Resmi ISB LKPP / SiRUP (Opsional)
            </label>
            <input
              id="isb-url"
              type="url"
              value={customIsbUrl}
              onChange={(e) => setCustomIsbUrl(e.target.value)}
              placeholder="Default: https://sirup.inaproc.id/sirup/rekap/klpd/D98 atau URL isb.lkpp.go.id..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              disabled={syncing}
              onClick={handleManualSync}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Menyinkronkan...' : 'Sinkronisasi Manual SiRUP'}
            </button>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mt-4 flex items-start gap-2.5 rounded-lg border p-3 text-xs ${
              feedback.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200'
                : feedback.type === 'warn'
                  ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
            }`}
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* Alternatif Impor Excel / CSV / JSON & Backup */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Impor Data Resmi SiRUP (Excel, CSV, atau JSON)
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Apabila akses langsung terhalang Cloudflare/autentikasi, ekspor data RUP Kabupaten Karawang dari portal SiRUP LKPP lalu unggah ke sini. Sistem otomatis memvalidasi duplikat berdasarkan ID RUP + Tahun Anggaran serta mencatat snapshot perubahan.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700">
              <Upload className="h-4 w-4" />
              {importing ? 'Mengimpor...' : 'Unggah Excel / CSV / JSON'}
              <input type="file" accept=".xlsx,.xls,.csv,.json" onChange={handleImportFile} disabled={importing} className="hidden" />
            </label>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh Template Excel
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Cadangan Basis Data (Backup)
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Unduh salinan cadangan penuh basis data SQLite (paket RUP resmi, snapshot perubahan, data pelaksanaan, Pokir, temuan tindak lanjut, dan konfigurasi parameter EWS) dalam format JSON terstruktur.
          </p>
          <div className="mt-4">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <Database className="h-4 w-4" />
              Unduh Cadangan Basis Data
            </button>
          </div>
        </div>
      </div>

      {/* Sync History Table */}
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Riwayat Sinkronisasi &amp; Impor Data</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                <th className="px-4 py-2.5">Waktu</th>
                <th className="px-4 py-2.5">Sumber &amp; Mode</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Diproses / Baru / Duplikat</th>
                <th className="px-4 py-2.5">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {syncLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    Belum ada riwayat sinkronisasi atau impor data.
                  </td>
                </tr>
              ) : (
                syncLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 tabular-nums text-slate-500">{formatDateTime(l.waktuSync)}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-900 dark:text-white">{l.mode}</div>
                      <div className="max-w-xs truncate text-[11px] text-slate-500">{l.sumber}</div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] font-semibold">
                      {l.status}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {l.jumlahDiproses} / {l.jumlahBaru} / {l.jumlahDuplikatDilewati}
                    </td>
                    <td className="px-4 py-2.5 max-w-md text-slate-600 dark:text-slate-300">{l.pesan}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
