import React, { useEffect } from 'react';
import { ExternalLink, ShieldAlert, X } from 'lucide-react';
import { formatRupiah, formatTanggal, isValidSafeUrl } from '../shared/formatters.ts';
import {
  DEFAULT_RISK_CONFIG,
  detectScheduleAnomalies,
  evaluateMethodCompliance,
} from '../shared/riskEngine.ts';
import type {
  ExecutionRecord,
  PackageRiskAssessment,
  RiskConfig,
  RupPackage,
} from '../shared/types.ts';

interface PackageDetailDrawerProps {
  pkg: RupPackage | null;
  risk?: PackageRiskAssessment;
  execution?: ExecutionRecord | null;
  riskConfig?: RiskConfig;
  onClose: () => void;
  onCreateFinding?: (pkg: RupPackage) => void;
  canCreateFinding?: boolean;
}

export function riskBadgeStyle(kategori: string): string {
  switch (kategori) {
    case 'Risiko Sangat Tinggi':
    case 'Risiko Tinggi':
      return 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300';
    case 'Risiko Sedang':
      return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300';
    case 'Risiko Rendah':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300';
    default:
      return 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
}

export const PackageDetailDrawer: React.FC<PackageDetailDrawerProps> = ({
  pkg,
  risk,
  execution,
  riskConfig = DEFAULT_RISK_CONFIG,
  onClose,
  onCreateFinding,
  canCreateFinding,
}) => {
  useEffect(() => {
    if (!pkg) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pkg, onClose]);

  if (!pkg) return null;

  const compliance = evaluateMethodCompliance(pkg, riskConfig);
  const schedule = detectScheduleAnomalies(pkg, riskConfig);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pkg-drawer-title"
    >
      <div className="h-full w-full max-w-2xl overflow-y-auto border-l border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
              <span>ID RUP: {pkg.idRup}</span>
              <span aria-hidden="true">·</span>
              <span>TA {pkg.tahunAnggaran}</span>
              <span aria-hidden="true">·</span>
              <span>{pkg.isSimulasi ? 'DATA SIMULASI' : pkg.sumberData}</span>
            </div>
            <h2 id="pkg-drawer-title" className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-white">
              {pkg.namaPaket}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{pkg.namaOpd}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup rincian paket RUP"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Ringkasan Anggaran & Status Risiko */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">Pagu Anggaran RUP</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {pkg.paguAnggaran > 0 ? formatRupiah(pkg.paguAnggaran) : 'Belum Tercantum'}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {pkg.kategoriPengadaan} · {pkg.metodePengadaan} · {pkg.jenisPengadaan}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">Skor Risiko Awal (EWS)</div>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {risk?.belumDapatDinilai ? 'N/A' : `${risk?.skor ?? 0} / 100`}
              </span>
              <span className={`rounded border px-2 py-0.5 text-xs font-medium ${riskBadgeStyle(risk?.kategori || '')}`}>
                {risk?.kategori || 'Belum Dinilai'}
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Status RUP: {pkg.statusPengumuman}
            </div>
          </div>
        </div>

        {/* Rincian Perencanaan & Jadwal */}
        <section className="mt-6">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Informasi Rencana Umum Pengadaan</h3>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-slate-200 pt-3 text-sm sm:grid-cols-2 dark:border-slate-800">
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Program / Kegiatan</dt>
              <dd className="mt-0.5 text-slate-800 dark:text-slate-200">{pkg.program} — {pkg.kegiatan}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Subkegiatan &amp; Sumber Dana</dt>
              <dd className="mt-0.5 text-slate-800 dark:text-slate-200">{pkg.subkegiatan} · {pkg.sumberDana}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Lokasi Pekerjaan</dt>
              <dd className="mt-0.5 text-slate-800 dark:text-slate-200">{pkg.lokasiPekerjaan || 'Belum Tercantum'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Tanggal Pembaruan SiRUP</dt>
              <dd className="mt-0.5 tabular-nums text-slate-800 dark:text-slate-200">{formatTanggal(pkg.tanggalPembaruan)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Rencana Pemilihan Penyedia</dt>
              <dd className="mt-0.5 tabular-nums text-slate-800 dark:text-slate-200">
                {formatTanggal(pkg.jadwalPemilihanMulai)} s.d. {formatTanggal(pkg.jadwalPemilihanSelesai)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Rencana Pelaksanaan Kontrak</dt>
              <dd className="mt-0.5 tabular-nums text-slate-800 dark:text-slate-200">
                {formatTanggal(pkg.jadwalPelaksanaanMulai)} s.d. {formatTanggal(pkg.jadwalPelaksanaanSelesai)}
              </dd>
            </div>
          </dl>
        </section>

        {/* Evaluasi Metode & Jadwal */}
        <section className="mt-6 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Analisis Kesesuaian Metode &amp; Jadwal</h3>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950">
            <div className="font-semibold text-slate-900 dark:text-white">
              Kesesuaian Metode: {compliance.status}
            </div>
            <p className="mt-1 text-slate-600 dark:text-slate-300">{compliance.alasan}</p>
            <p className="mt-1 text-slate-500 dark:text-slate-400">Pertimbangan: {compliance.dasarPertimbangan}</p>
          </div>

          {schedule.detail.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <div className="font-semibold">Catatan Anomali Jadwal RUP</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {schedule.detail.map((d, idx) => (
                  <li key={idx}>{d}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Pelaksanaan Kontrak */}
        <section className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Status Pelaksanaan &amp; Kontrak</h3>
          {execution && execution.statusPekerjaan !== 'Data Belum Tersedia' ? (
            <div className="mt-2 rounded-lg border border-slate-200 p-3.5 text-xs dark:border-slate-800">
              <div className="grid grid-cols-2 gap-2">
                <div><span className="text-slate-500">Penyedia:</span> <strong className="text-slate-900 dark:text-white">{execution.namaPenyedia}</strong></div>
                <div><span className="text-slate-500">No. Kontrak:</span> <span className="font-mono">{execution.nomorKontrak}</span></div>
                <div><span className="text-slate-500">Nilai Kontrak:</span> <span className="tabular-nums font-semibold">{formatRupiah(execution.nilaiKontrak)}</span></div>
                <div><span className="text-slate-500">Progres Fisik/Keu:</span> <span className="tabular-nums">{execution.progresFisik}% / {execution.progresKeuangan}% (Deviasi {execution.deviasiProgres}%)</span></div>
                <div><span className="text-slate-500">Status:</span> <strong>{execution.statusPekerjaan}</strong></div>
                <div><span className="text-slate-500">PHO / FHO:</span> {execution.statusPho} / {execution.statusFho}</div>
              </div>
              {execution.permasalahan && (
                <p className="mt-2 text-slate-600 dark:text-slate-300">Permasalahan: {execution.permasalahan}</p>
              )}
            </div>
          ) : (
            <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              Data Belum Tersedia — Data pelaksanaan dari SPSE/E-Katalog/kontrak belum terintegrasi untuk paket ini. Status kontrak tidak disimpulkan dari data SiRUP.
            </p>
          )}
        </section>

        {/* Indikator Risiko & Rekomendasi */}
        <section className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Rincian Indikator Risiko &amp; Langkah Pengawasan</h3>
          {risk && risk.indikator.length > 0 ? (
            <div className="mt-3 space-y-2.5">
              {risk.indikator.map((ind) => (
                <div key={ind.kode} className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {ind.kode} · {ind.nama}
                    </span>
                    <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                      Skor +{ind.skor} (Bobot {ind.bobot}x)
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{ind.alasan}</p>
                  <p className="mt-1 text-blue-700 dark:text-blue-300">Rekomendasi APIP: {ind.rekomendasi}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Tidak ada indikator risiko terpicu pada parameter pengawasan saat ini.
            </p>
          )}

          <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            <span>{risk?.disclaimer}</span>
          </div>
        </section>

        {/* Footer Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          {isValidSafeUrl(pkg.tautanSirup) && (
            <a
              href={pkg.tautanSirup}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Buka Sumber SiRUP (D98)
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}

          {canCreateFinding && onCreateFinding && (
            <button
              type="button"
              onClick={() => onCreateFinding(pkg)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
            >
              Catat Tindak Lanjut Pengawasan
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
