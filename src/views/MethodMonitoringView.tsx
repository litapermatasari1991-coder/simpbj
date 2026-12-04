import React, { useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import { formatNumber, formatRupiah } from '../shared/formatters.ts';
import { evaluateMethodCompliance } from '../shared/riskEngine.ts';
import type { MetodePengadaan, RiskConfig, RupPackage, UserRole } from '../shared/types.ts';

interface MethodMonitoringViewProps {
  packages: RupPackage[];
  riskConfig: RiskConfig;
  onSaveConfig: (next: RiskConfig) => Promise<void>;
  onSelectPackage: (pkg: RupPackage) => void;
  userRole: UserRole;
}

const METHOD_GROUPS: MetodePengadaan[] = [
  'Tender',
  'Tender Cepat',
  'Seleksi',
  'Pengadaan Langsung',
  'Penunjukan Langsung',
  'E-Purchasing',
  'Metode Lainnya',
  'Swakelola',
];

export const MethodMonitoringView: React.FC<MethodMonitoringViewProps> = ({
  packages,
  riskConfig,
  onSaveConfig,
  onSelectPackage,
  userRole,
}) => {
  const [selectedMethod, setSelectedMethod] = useState<string>('ALL');
  const [draftConfig, setDraftConfig] = useState<RiskConfig>(riskConfig);
  const [saving, setSaving] = useState(false);

  const totalPaguAll = useMemo(
    () => packages.reduce((s, p) => s + p.paguAnggaran, 0),
    [packages]
  );

  const methodSummaries = useMemo(() => {
    return METHOD_GROUPS.map((metode) => {
      const list = packages.filter((p) => p.metodePengadaan === metode);
      const pagu = list.reduce((s, p) => s + p.paguAnggaran, 0);
      const opdCount = new Set(list.map((p) => p.namaOpd)).size;
      return {
        metode,
        jumlah: list.length,
        pagu,
        persen: totalPaguAll > 0 ? (pagu / totalPaguAll) * 100 : 0,
        opdCount,
        isSwakelola: metode === 'Swakelola',
      };
    });
  }, [packages, totalPaguAll]);

  const complianceList = useMemo(() => {
    return packages
      .filter((p) => selectedMethod === 'ALL' || p.metodePengadaan === selectedMethod)
      .map((pkg) => ({
        pkg,
        check: evaluateMethodCompliance(pkg, riskConfig),
      }));
  }, [packages, selectedMethod, riskConfig]);

  const canEditThreshold = ['SUPER_ADMIN', 'AUDITOR_APIP', 'INSPEKTUR'].includes(userRole);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveConfig(draftConfig);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Cards by Method (Swakelola separated) */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {methodSummaries.map((m) => {
          const active = selectedMethod === m.metode;
          return (
            <button
              key={m.metode}
              type="button"
              onClick={() => setSelectedMethod(active ? 'ALL' : m.metode)}
              className={`rounded-xl border p-4 text-left transition-colors ${
                active
                  ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  {m.metode}
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {m.persen.toFixed(1)}%
                </span>
              </div>
              <div className="mt-2 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {formatRupiah(m.pagu, true)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {formatNumber(m.jumlah)} paket · {m.opdCount} OPD
                {m.isSwakelola ? ' · Kelompok Swakelola' : ''}
              </div>
            </button>
          );
        })}
      </div>

      {/* Configurable Threshold Panel */}
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Parameter Batas Nilai Metode Pengadaan (Dapat Dikonfigurasi)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Evaluasi mempertimbangkan jenis pengadaan, nilai pagu, serta pengecualian regulasi (E-Purchasing &amp; Penunjukan Langsung).
            </p>
          </div>
          {canEditThreshold && (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Parameter'}
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="pl-barang" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Batas PL Barang / Jasa Lainnya (Rp)
            </label>
            <input
              id="pl-barang"
              type="number"
              disabled={!canEditThreshold}
              value={draftConfig.batasPengadaanLangsungBarangJasa}
              onChange={(e) =>
                setDraftConfig((c) => ({ ...c, batasPengadaanLangsungBarangJasa: Number(e.target.value) || 0 }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono tabular-nums disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:disabled:bg-slate-800"
            />
          </div>
          <div>
            <label htmlFor="pl-konstruksi" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Batas PL Pekerjaan Konstruksi (Rp)
            </label>
            <input
              id="pl-konstruksi"
              type="number"
              disabled={!canEditThreshold}
              value={draftConfig.batasPengadaanLangsungKonstruksi}
              onChange={(e) =>
                setDraftConfig((c) => ({ ...c, batasPengadaanLangsungKonstruksi: Number(e.target.value) || 0 }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono tabular-nums disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:disabled:bg-slate-800"
            />
          </div>
          <div>
            <label htmlFor="pl-konsultansi" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Batas PL Jasa Konsultansi (Rp)
            </label>
            <input
              id="pl-konsultansi"
              type="number"
              disabled={!canEditThreshold}
              value={draftConfig.batasPengadaanLangsungKonsultansi}
              onChange={(e) =>
                setDraftConfig((c) => ({ ...c, batasPengadaanLangsungKonsultansi: Number(e.target.value) || 0 }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono tabular-nums disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:disabled:bg-slate-800"
            />
          </div>
        </div>
      </form>

      {/* Compliance Table */}
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Analisis Kesesuaian Metode Pengadaan {selectedMethod !== 'ALL' ? `(${selectedMethod})` : ''}
          </h3>
          {selectedMethod !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedMethod('ALL')}
              className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Tampilkan Semua Metode
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                <th className="px-4 py-2.5 font-medium">ID RUP</th>
                <th className="px-4 py-2.5 font-medium">Paket &amp; OPD</th>
                <th className="px-4 py-2.5 font-medium">Jenis &amp; Metode</th>
                <th className="px-4 py-2.5 text-right font-medium">Pagu</th>
                <th className="px-4 py-2.5 font-medium">Status Kesesuaian</th>
                <th className="px-4 py-2.5 font-medium">Pertimbangan &amp; Dasar Evaluasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {complianceList.map(({ pkg, check }) => {
                const badgeCls =
                  check.status === 'Indikasi Ketidaksesuaian'
                    ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300'
                    : check.status === 'Perlu Verifikasi Pengecualian'
                      ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                      : check.status === 'Sesuai Ketentuan Umum'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
                return (
                  <tr key={pkg.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono tabular-nums">{pkg.idRup}</td>
                    <td className="px-4 py-2.5 max-w-xs">
                      <button
                        type="button"
                        onClick={() => onSelectPackage(pkg)}
                        className="text-left font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {pkg.namaPaket}
                      </button>
                      <div className="text-[11px] text-slate-500">{pkg.namaOpd}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div>{pkg.metodePengadaan}</div>
                      <div className="text-[11px] text-slate-500">{pkg.jenisPengadaan}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium">
                      {formatRupiah(pkg.paguAnggaran)}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${badgeCls}`}>
                        {check.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 max-w-sm text-slate-600 dark:text-slate-300">
                      <div>{check.alasan}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{check.dasarPertimbangan}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
