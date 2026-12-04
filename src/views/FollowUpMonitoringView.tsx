import React, { useMemo, useState } from 'react';
import { AlertTriangle, FileUp, Lock, Plus } from 'lucide-react';
import { formatTanggal } from '../shared/formatters.ts';
import type {
  AuditFinding,
  DataMode,
  RupPackage,
  StatusTindakLanjut,
  SupportingDocMeta,
  UserRole,
} from '../shared/types.ts';

interface FollowUpMonitoringViewProps {
  findings: AuditFinding[];
  packages: RupPackage[];
  dataMode: DataMode;
  selectedYear: number;
  userRole: UserRole;
  userName: string;
  userOpd?: string;
  onCreateFinding: (finding: AuditFinding) => Promise<void>;
  onUpdateFinding: (
    id: string,
    payload: {
      statusTindakLanjut?: StatusTindakLanjut;
      catatanAuditor?: string;
      dokumenPendukung?: SupportingDocMeta[];
      catatanPerubahan?: string;
    }
  ) => Promise<void>;
  onOpenLogin: () => void;
}

const STATUS_OPTIONS: StatusTindakLanjut[] = [
  'Belum ditindaklanjuti',
  'Dalam proses',
  'Telah ditindaklanjuti',
  'Belum sesuai rekomendasi',
  'Selesai diverifikasi',
];

export const FollowUpMonitoringView: React.FC<FollowUpMonitoringViewProps> = ({
  findings,
  packages,
  dataMode,
  selectedYear,
  userRole,
  userName,
  userOpd,
  onCreateFinding,
  onUpdateFinding,
  onOpenLogin,
}) => {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedFinding, setSelectedFinding] = useState<AuditFinding | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    nomorTemuan: `LHR-700/${Math.floor(100 + Math.random() * 899)}/INSP-KRW/${selectedYear}`,
    idRup: packages[0]?.idRup || '',
    uraianPermasalahan: '',
    kriteriaDasarHukum: '',
    penyebab: '',
    akibatRisiko: '',
    rekomendasi: '',
    penanggungJawab: '',
    batasWaktu: `${selectedYear}-06-30`,
    catatanAuditor: '',
  });

  if (userRole === 'PUBLIK') {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
          Akses Terbatas — Dokumen Pengawasan Internal APIP
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Modul Monitoring Tindak Lanjut Hasil Pengawasan memuat catatan audit internal, rekomendasi APIP, dan dokumen klarifikasi yang tidak bersifat terbuka untuk publik. Silakan masuk menggunakan akun Inspektorat atau Perangkat Daerah terkait.
        </p>
        <button
          type="button"
          onClick={onOpenLogin}
          className="mt-5 rounded-lg bg-blue-600 px-5 py-2 text-xs font-medium text-white hover:bg-blue-700"
        >
          Masuk Akun Instansi
        </button>
      </div>
    );
  }

  const canCreate = ['SUPER_ADMIN', 'AUDITOR_APIP', 'INSPEKTUR'].includes(userRole) && dataMode === 'RESMI';
  const canVerify = ['SUPER_ADMIN', 'AUDITOR_APIP', 'INSPEKTUR'].includes(userRole) && dataMode === 'RESMI';
  const canUploadOpd = dataMode === 'RESMI' && ['SUPER_ADMIN', 'AUDITOR_APIP', 'INSPEKTUR', 'PERANGKAT_DAERAH'].includes(userRole);

  const visibleFindings = useMemo(() => {
    return findings.filter((f) => {
      if (userRole === 'PERANGKAT_DAERAH' && userOpd && f.namaOpd !== userOpd) return false;
      if (statusFilter !== 'ALL' && f.statusTindakLanjut !== statusFilter) return false;
      return true;
    });
  }, [findings, userRole, userOpd, statusFilter]);

  const overdueFindings = useMemo(() => {
    const today = new Date();
    return visibleFindings.filter(
      (f) => f.statusTindakLanjut !== 'Selesai diverifikasi' && f.batasWaktu && new Date(f.batasWaktu) < today
    );
  }, [visibleFindings]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const pkg = packages.find((p) => p.idRup === form.idRup) || packages[0];
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await onCreateFinding({
        id: `fnd_${Date.now()}`,
        nomorTemuan: form.nomorTemuan,
        tahunAnggaran: pkg?.tahunAnggaran || selectedYear,
        namaOpd: pkg?.namaOpd || 'Inspektorat Daerah Kabupaten Karawang',
        idRup: pkg?.idRup || form.idRup || '-',
        namaPaket: pkg?.namaPaket || '-',
        uraianPermasalahan: form.uraianPermasalahan,
        kriteriaDasarHukum: form.kriteriaDasarHukum,
        penyebab: form.penyebab,
        akibatRisiko: form.akibatRisiko,
        rekomendasi: form.rekomendasi,
        penanggungJawab: form.penanggungJawab,
        batasWaktu: form.batasWaktu,
        dokumenPendukung: [],
        statusTindakLanjut: 'Belum ditindaklanjuti',
        catatanAuditor: form.catatanAuditor,
        riwayatStatus: [
          {
            tanggal: now.slice(0, 10),
            statusSebelumnya: 'Baru',
            statusBaru: 'Belum ditindaklanjuti',
            oleh: userName,
            catatan: 'Pencatatan temuan pengawasan baru.',
          },
        ],
        createdAt: now,
        updatedAt: now,
        isSimulasi: false,
      });
      setShowCreate(false);
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (finding: AuditFinding, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const newDoc: SupportingDocMeta = {
      id: `doc_${Date.now()}`,
      nama: file.name,
      ukuran: file.size,
      tipe: file.type || 'application/octet-stream',
      tanggalUnggah: new Date().toISOString().slice(0, 10),
      pengunggah: userName,
    };
    await onUpdateFinding(finding.id, {
      dokumenPendukung: [...finding.dokumenPendukung, newDoc],
      statusTindakLanjut:
        finding.statusTindakLanjut === 'Belum ditindaklanjuti' ? 'Telah ditindaklanjuti' : finding.statusTindakLanjut,
      catatanPerubahan: `Mengunggah dokumen pendukung: ${file.name}`,
    });
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      {overdueFindings.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>Notifikasi Batas Waktu:</strong> Terdapat {overdueFindings.length} temuan pengawasan yang melewati batas waktu tindak lanjut dan belum berstatus Selesai Diverifikasi.
          </span>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter Status Tindak Lanjut"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value="ALL">Semua Status ({findings.length})</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Catat Temuan Pengawasan
          </button>
        )}
      </div>

      {dataMode === 'SIMULASI' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          Menampilkan contoh catatan tindak lanjut dalam mode DATA SIMULASI. Beralih ke Data Resmi untuk mencatat dan memverifikasi temuan pengawasan resmi.
        </div>
      )}

      {showCreate && canCreate && (
        <form onSubmit={handleCreate} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3.5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Formulir Temuan &amp; Rekomendasi Pengawasan</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="fnd-no" className="block text-xs font-medium">Nomor Temuan</label>
              <input
                id="fnd-no"
                required
                value={form.nomorTemuan}
                onChange={(e) => setForm((f) => ({ ...f, nomorTemuan: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="fnd-pkg" className="block text-xs font-medium">Paket RUP Terkait</label>
              <select
                id="fnd-pkg"
                value={form.idRup}
                onChange={(e) => setForm((f) => ({ ...f, idRup: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {packages.map((p) => (
                  <option key={p.id} value={p.idRup}>
                    [{p.idRup}] {p.namaOpd} — {p.namaPaket}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="fnd-masalah" className="block text-xs font-medium">Uraian Permasalahan</label>
              <textarea
                id="fnd-masalah"
                required
                rows={2}
                value={form.uraianPermasalahan}
                onChange={(e) => setForm((f) => ({ ...f, uraianPermasalahan: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="fnd-kriteria" className="block text-xs font-medium">Kriteria / Dasar Hukum</label>
              <textarea
                id="fnd-kriteria"
                rows={2}
                value={form.kriteriaDasarHukum}
                onChange={(e) => setForm((f) => ({ ...f, kriteriaDasarHukum: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="fnd-penyebab" className="block text-xs font-medium">Penyebab</label>
              <input
                id="fnd-penyebab"
                value={form.penyebab}
                onChange={(e) => setForm((f) => ({ ...f, penyebab: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="fnd-akibat" className="block text-xs font-medium">Akibat / Risiko</label>
              <input
                id="fnd-akibat"
                value={form.akibatRisiko}
                onChange={(e) => setForm((f) => ({ ...f, akibatRisiko: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="fnd-batas" className="block text-xs font-medium">Batas Waktu Tindak Lanjut</label>
              <input
                id="fnd-batas"
                type="date"
                required
                value={form.batasWaktu}
                onChange={(e) => setForm((f) => ({ ...f, batasWaktu: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="fnd-rek" className="block text-xs font-medium">Rekomendasi APIP</label>
              <input
                id="fnd-rek"
                required
                value={form.rekomendasi}
                onChange={(e) => setForm((f) => ({ ...f, rekomendasi: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="fnd-pj" className="block text-xs font-medium">Penanggung Jawab Tindak Lanjut</label>
              <input
                id="fnd-pj"
                required
                value={form.penanggungJawab}
                onChange={(e) => setForm((f) => ({ ...f, penanggungJawab: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs">Batal</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white">
              {saving ? 'Menyimpan...' : 'Simpan Temuan'}
            </button>
          </div>
        </form>
      )}

      {/* Findings List */}
      <div className="space-y-3.5">
        {visibleFindings.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            Belum ada temuan pengawasan pada filter status ini.
          </div>
        ) : (
          visibleFindings.map((f) => (
            <div key={f.id} className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-white">{f.nomorTemuan}</span>
                    <span>·</span>
                    <span>ID RUP: {f.idRup}</span>
                    <span>·</span>
                    <span>Batas: {formatTanggal(f.batasWaktu)}</span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{f.namaPaket}</h3>
                  <p className="text-xs text-slate-500">{f.namaOpd} · PJ: {f.penanggungJawab}</p>
                </div>

                <div className="flex items-center gap-2">
                  {canVerify ? (
                    <select
                      aria-label={`Ubah status temuan ${f.nomorTemuan}`}
                      value={f.statusTindakLanjut}
                      onChange={(e) =>
                        onUpdateFinding(f.id, {
                          statusTindakLanjut: e.target.value as StatusTindakLanjut,
                          catatanPerubahan: `Status diperbarui oleh ${userName}`,
                        })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  ) : (
                    <span className="rounded border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-800">
                      {f.statusTindakLanjut}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 text-xs md:grid-cols-2 dark:border-slate-800">
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200">Permasalahan &amp; Kriteria:</div>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{f.uraianPermasalahan}</p>
                  <p className="mt-1 text-[11px] text-slate-500">Dasar: {f.kriteriaDasarHukum}</p>
                </div>
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200">Rekomendasi &amp; Catatan Auditor:</div>
                  <p className="mt-0.5 text-blue-700 dark:text-blue-300">{f.rekomendasi}</p>
                  {f.catatanAuditor && <p className="mt-1 text-slate-600 dark:text-slate-400">Auditor: {f.catatanAuditor}</p>}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-slate-500">
                    Dokumen Pendukung: <strong>{f.dokumenPendukung.length} berkas</strong>
                  </span>
                  {f.dokumenPendukung.map((d) => (
                    <span key={d.id} className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {d.nama} ({d.tanggalUnggah})
                    </span>
                  ))}
                  {canUploadOpd && (
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                      <FileUp className="h-3 w-3" />
                      Unggah Bukti TL
                      <input type="file" onChange={(e) => handleFileUpload(f, e)} className="hidden" />
                    </label>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedFinding(selectedFinding?.id === f.id ? null : f)}
                  className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  {selectedFinding?.id === f.id ? 'Tutup Riwayat Status' : `Riwayat Status (${f.riwayatStatus.length})`}
                </button>
              </div>

              {selectedFinding?.id === f.id && (
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">Riwayat Perubahan Status</div>
                  <ul className="mt-2 space-y-1.5">
                    {f.riwayatStatus.map((h, idx) => (
                      <li key={idx} className="text-slate-600 dark:text-slate-300">
                        <span className="font-mono">{h.tanggal}</span> · {h.statusSebelumnya} → <strong>{h.statusBaru}</strong> oleh {h.oleh} ({h.catatan})
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
