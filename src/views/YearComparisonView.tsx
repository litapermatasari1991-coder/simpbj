import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatNumber, formatRupiah } from '../shared/formatters.ts';
import type { PackageRiskAssessment, RupPackage } from '../shared/types.ts';

interface YearComparisonViewProps {
  allPackagesAllYears: RupPackage[];
  riskMap: Map<string, PackageRiskAssessment>;
}

export const YearComparisonView: React.FC<YearComparisonViewProps> = ({
  allPackagesAllYears,
  riskMap,
}) => {
  const years = useMemo(() => {
    const set = new Set<number>([2025, 2026, 2027]);
    for (const p of allPackagesAllYears) set.add(p.tahunAnggaran);
    return Array.from(set).sort((a, b) => a - b);
  }, [allPackagesAllYears]);

  const yearStats = useMemo(() => {
    return years.map((yr, idx) => {
      const list = allPackagesAllYears.filter((p) => p.tahunAnggaran === yr);
      const totalPagu = list.reduce((s, p) => s + p.paguAnggaran, 0);
      const paguPenyedia = list.filter((p) => p.kategoriPengadaan === 'Penyedia').reduce((s, p) => s + p.paguAnggaran, 0);
      const paguSwakelola = list.filter((p) => p.kategoriPengadaan === 'Swakelola').reduce((s, p) => s + p.paguAnggaran, 0);
      const countBerisiko = list.filter((p) => {
        const r = riskMap.get(`${p.tahunAnggaran}::${p.idRup}`);
        return r && !r.belumDapatDinilai && (r.kategori === 'Risiko Tinggi' || r.kategori === 'Risiko Sangat Tinggi');
      }).length;
      const incompleteCount = list.filter((p) => riskMap.get(`${p.tahunAnggaran}::${p.idRup}`)?.belumDapatDinilai).length;

      let prevPagu = 0;
      if (idx > 0) {
        const prevList = allPackagesAllYears.filter((p) => p.tahunAnggaran === years[idx - 1]);
        prevPagu = prevList.reduce((s, p) => s + p.paguAnggaran, 0);
      }
      const deltaNominal = prevPagu > 0 ? totalPagu - prevPagu : null;
      const deltaPersen = prevPagu > 0 ? ((totalPagu - prevPagu) / prevPagu) * 100 : null;

      return {
        tahun: yr,
        jumlahPaket: list.length,
        totalPagu,
        paguPenyedia,
        paguSwakelola,
        countBerisiko,
        incompleteCount,
        deltaNominal,
        deltaPersen,
        belumLengkap: list.length === 0 || incompleteCount > 0,
      };
    });
  }, [years, allPackagesAllYears, riskMap]);

  const methodComparison = useMemo(() => {
    const methods = ['Tender', 'Tender Cepat', 'Seleksi', 'Pengadaan Langsung', 'Penunjukan Langsung', 'E-Purchasing', 'Swakelola'];
    return methods.map((m) => {
      const row: Record<string, string | number> = { metode: m };
      for (const yr of years) {
        row[`TA ${yr}`] = allPackagesAllYears
          .filter((p) => p.tahunAnggaran === yr && p.metodePengadaan === m)
          .reduce((s, p) => s + p.paguAnggaran, 0);
      }
      return row;
    });
  }, [years, allPackagesAllYears]);

  return (
    <div className="space-y-6">
      {/* Year Comparison Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {yearStats.map((ys) => (
          <div key={ys.tahun} className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Tahun Anggaran {ys.tahun}</h3>
              {ys.belumLengkap && (
                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  {ys.jumlahPaket === 0 ? 'Data Belum Tersedia' : 'Sebagian Data Belum Lengkap'}
                </span>
              )}
            </div>
            <div className="mt-3 text-xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
              {formatRupiah(ys.totalPagu, true)}
            </div>
            <div className="mt-1 text-xs tabular-nums text-slate-500">
              {formatNumber(ys.jumlahPaket)} paket · {ys.countBerisiko} terindikasi risiko tinggi
            </div>
            {ys.deltaNominal !== null && ys.deltaPersen !== null && (
              <div className="mt-2 border-t border-slate-100 pt-2 text-xs font-mono tabular-nums text-slate-700 dark:border-slate-800 dark:text-slate-300">
                Pertumbuhan: {ys.deltaNominal >= 0 ? '+' : ''}{formatRupiah(ys.deltaNominal, true)} ({ys.deltaPersen.toFixed(1)}%)
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Tren Pagu Penyedia vs Swakelola Antar Tahun
          </h3>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearStats} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="tahun" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tickFormatter={(v) => formatRupiah(Number(v), true)} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip formatter={(val) => formatRupiah(Number(val))} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="paguPenyedia" name="Penyedia" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="paguSwakelola" name="Swakelola" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Perbandingan Pagu Berdasarkan Metode Pengadaan
          </h3>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={methodComparison} margin={{ top: 8, right: 12, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="metode" tick={{ fontSize: 10, fill: '#475569' }} interval={0} angle={-15} textAnchor="end" height={48} />
                <YAxis tickFormatter={(v) => formatRupiah(Number(v), true)} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip formatter={(val) => formatRupiah(Number(val))} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                {years.map((yr, i) => (
                  <Bar
                    key={yr}
                    dataKey={`TA ${yr}`}
                    fill={i === 0 ? '#64748B' : i === 1 ? '#0EA5E9' : '#2563EB'}
                    radius={[4, 4, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
