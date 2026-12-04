import React, { useMemo, useState } from 'react';
import { Calendar, Clock, GanttChart } from 'lucide-react';
import { formatRupiah, formatTanggal } from '../shared/formatters.ts';
import { DEFAULT_RISK_CONFIG, detectScheduleAnomalies } from '../shared/riskEngine.ts';
import type { ExecutionRecord, RiskConfig, RupPackage } from '../shared/types.ts';

interface ScheduleMonitoringViewProps {
  packages: RupPackage[];
  executions: ExecutionRecord[];
  selectedYear: number;
  riskConfig?: RiskConfig;
  onSelectPackage: (pkg: RupPackage) => void;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];

export const ScheduleMonitoringView: React.FC<ScheduleMonitoringViewProps> = ({
  packages,
  executions,
  selectedYear,
  riskConfig = DEFAULT_RISK_CONFIG,
  onSelectPackage,
}) => {
  const [viewMode, setViewMode] = useState<'gantt' | 'calendar' | 'anomali'>('gantt');
  const [anomalyFilter, setAnomalyFilter] = useState<string>('ALL');

  const execMap = useMemo(
    () => new Map(executions.map((e) => [`${e.tahunAnggaran}::${e.idRup}`, e])),
    [executions]
  );

  const analyzed = useMemo(() => {
    return packages.map((pkg) => ({
      pkg,
      anomaly: detectScheduleAnomalies(pkg, riskConfig),
      exec: execMap.get(`${pkg.tahunAnggaran}::${pkg.idRup}`) ?? null,
    }));
  }, [packages, riskConfig, execMap]);

  const counts = useMemo(() => {
    let terlewati = 0;
    let belumLengkap = 0;
    let akhirTahun = 0;
    let singkat = 0;
    let tidakKonsisten = 0;
    for (const item of analyzed) {
      if (item.anomaly.jadwalTerlewati) terlewati++;
      if (item.anomaly.jadwalBelumLengkap) belumLengkap++;
      if (item.anomaly.konsentrasiAkhirTahun) akhirTahun++;
      if (item.anomaly.pelaksanaanSingkat) singkat++;
      if (item.anomaly.urutanTidakKonsisten) tidakKonsisten++;
    }
    return { terlewati, belumLengkap, akhirTahun, singkat, tidakKonsisten };
  }, [analyzed]);

  const filteredList = useMemo(() => {
    return analyzed.filter(({ anomaly }) => {
      if (anomalyFilter === 'TERLEWATI') return anomaly.jadwalTerlewati;
      if (anomalyFilter === 'BELUM_LENGKAP') return anomaly.jadwalBelumLengkap;
      if (anomalyFilter === 'AKHIR_TAHUN') return anomaly.konsentrasiAkhirTahun;
      if (anomalyFilter === 'SINGKAT') return anomaly.pelaksanaanSingkat;
      if (anomalyFilter === 'TIDAK_KONSISTEN') return anomaly.urutanTidakKonsisten;
      return true;
    });
  }, [analyzed, anomalyFilter]);

  const monthSpan = (startStr: string, endStr: string) => {
    if (!startStr || !endStr) return null;
    const s = new Date(startStr);
    const e = new Date(endStr);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
    const mStart = s.getUTCMonth();
    const mEnd = Math.max(mStart, e.getUTCMonth());
    return { startPct: (mStart / 12) * 100, widthPct: Math.max(4, ((mEnd - mStart + 1) / 12) * 100) };
  };

  return (
    <div className="space-y-5">
      {/* Distinction banner & summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <button
          type="button"
          onClick={() => {
            setAnomalyFilter(anomalyFilter === 'TERLEWATI' ? 'ALL' : 'TERLEWATI');
            setViewMode('anomali');
          }}
          className={`rounded-xl border p-3.5 text-left ${
            anomalyFilter === 'TERLEWATI' ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40' : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Pemilihan Terlewati</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">{counts.terlewati}</div>
        </button>
        <button
          type="button"
          onClick={() => {
            setAnomalyFilter(anomalyFilter === 'BELUM_LENGKAP' ? 'ALL' : 'BELUM_LENGKAP');
            setViewMode('anomali');
          }}
          className={`rounded-xl border p-3.5 text-left ${
            anomalyFilter === 'BELUM_LENGKAP' ? 'border-slate-500 bg-slate-100 dark:bg-slate-800' : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Jadwal Belum Lengkap</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">{counts.belumLengkap}</div>
        </button>
        <button
          type="button"
          onClick={() => {
            setAnomalyFilter(anomalyFilter === 'AKHIR_TAHUN' ? 'ALL' : 'AKHIR_TAHUN');
            setViewMode('anomali');
          }}
          className={`rounded-xl border p-3.5 text-left ${
            anomalyFilter === 'AKHIR_TAHUN' ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40' : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Konsentrasi Akhir Tahun</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">{counts.akhirTahun}</div>
        </button>
        <button
          type="button"
          onClick={() => {
            setAnomalyFilter(anomalyFilter === 'SINGKAT' ? 'ALL' : 'SINGKAT');
            setViewMode('anomali');
          }}
          className={`rounded-xl border p-3.5 text-left ${
            anomalyFilter === 'SINGKAT' ? 'border-red-500 bg-red-50 dark:bg-red-950/40' : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Pelaksanaan Singkat</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-red-600 dark:text-red-400">{counts.singkat}</div>
        </button>
        <button
          type="button"
          onClick={() => {
            setAnomalyFilter(anomalyFilter === 'TIDAK_KONSISTEN' ? 'ALL' : 'TIDAK_KONSISTEN');
            setViewMode('anomali');
          }}
          className={`rounded-xl border p-3.5 text-left ${
            anomalyFilter === 'TIDAK_KONSISTEN' ? 'border-red-500 bg-red-50 dark:bg-red-950/40' : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Urutan Tidak Konsisten</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-red-600 dark:text-red-400">{counts.tidakKonsisten}</div>
        </button>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setViewMode('gantt')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              viewMode === 'gantt' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <GanttChart className="h-3.5 w-3.5" />
            Gantt Chart / Timeline
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              viewMode === 'calendar' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            Kalender Bulanan
          </button>
          <button
            type="button"
            onClick={() => setViewMode('anomali')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              viewMode === 'anomali' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Daftar Anomali &amp; Realisasi
          </button>
        </div>

        <div className="flex items-center gap-4 text-[11px] text-slate-600 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm bg-blue-600" /> Rencana Pemilihan (SiRUP)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm bg-emerald-500" /> Rencana Pelaksanaan (SiRUP)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm bg-amber-500" /> Realisasi Kontrak
          </span>
        </div>
      </div>

      {viewMode === 'gantt' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <div className="min-w-[820px]">
              <div className="grid grid-cols-12 border-b border-slate-200 pb-2 text-[11px] font-medium text-slate-500 dark:border-slate-800">
                <div className="col-span-4 pr-3">Paket Pekerjaan &amp; OPD</div>
                <div className="col-span-8 grid grid-cols-12 text-center">
                  {MONTHS.map((m) => (
                    <div key={m}>{m}</div>
                  ))}
                </div>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredList.map(({ pkg, exec }) => {
                  const pem = monthSpan(pkg.jadwalPemilihanMulai, pkg.jadwalPemilihanSelesai);
                  const pel = monthSpan(pkg.jadwalPelaksanaanMulai, pkg.jadwalPelaksanaanSelesai);
                  const real = exec ? monthSpan(exec.tanggalMulai, exec.tanggalAkhir) : null;
                  return (
                    <div key={pkg.id} className="grid grid-cols-12 items-center py-2.5 text-xs">
                      <div className="col-span-4 pr-3">
                        <button
                          type="button"
                          onClick={() => onSelectPackage(pkg)}
                          className="line-clamp-1 text-left font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {pkg.namaPaket}
                        </button>
                        <div className="truncate text-[11px] text-slate-500">
                          {pkg.idRup} · {pkg.namaOpd}
                        </div>
                      </div>
                      <div className="col-span-8 space-y-1">
                        <div className="relative h-3 rounded bg-slate-100 dark:bg-slate-800">
                          {pem && (
                            <div
                              title={`Rencana Pemilihan: ${pkg.jadwalPemilihanMulai} s.d. ${pkg.jadwalPemilihanSelesai}`}
                              className="absolute top-0 h-3 rounded bg-blue-600"
                              style={{ left: `${pem.startPct}%`, width: `${pem.widthPct}%` }}
                            />
                          )}
                        </div>
                        <div className="relative h-3 rounded bg-slate-100 dark:bg-slate-800">
                          {pel && (
                            <div
                              title={`Rencana Pelaksanaan: ${pkg.jadwalPelaksanaanMulai} s.d. ${pkg.jadwalPelaksanaanSelesai}`}
                              className="absolute top-0 h-3 rounded bg-emerald-500"
                              style={{ left: `${pel.startPct}%`, width: `${pel.widthPct}%` }}
                            />
                          )}
                          {real && (
                            <div
                              title={`Realisasi Kontrak: ${exec?.tanggalMulai} s.d. ${exec?.tanggalAkhir}`}
                              className="absolute top-0.5 h-2 rounded bg-amber-500/90"
                              style={{ left: `${real.startPct}%`, width: `${real.widthPct}%` }}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {viewMode === 'calendar' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MONTHS.map((m, idx) => {
            const items = packages.filter((p) => {
              const d = p.jadwalPemilihanMulai ? new Date(p.jadwalPemilihanMulai) : null;
              return d && !Number.isNaN(d.getTime()) && d.getUTCMonth() === idx;
            });
            return (
              <div key={m} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {m} {selectedYear}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-slate-500">{items.length} paket</span>
                </div>
                <div className="mt-2.5 space-y-2">
                  {items.length === 0 ? (
                    <p className="text-xs text-slate-400">Tidak ada jadwal mulai pemilihan.</p>
                  ) : (
                    items.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onSelectPackage(p)}
                        className="block w-full rounded-lg border border-slate-100 bg-slate-50 p-2 text-left text-xs hover:border-blue-400 dark:border-slate-800 dark:bg-slate-950"
                      >
                        <div className="line-clamp-1 font-medium text-slate-900 dark:text-white">{p.namaPaket}</div>
                        <div className="mt-0.5 truncate text-[11px] text-slate-500">
                          {p.metodePengadaan} · {formatRupiah(p.paguAnggaran, true)}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewMode === 'anomali' && (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Menampilkan {filteredList.length} paket ({anomalyFilter === 'ALL' ? 'Semua Jadwal' : anomalyFilter})
            </span>
            {anomalyFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setAnomalyFilter('ALL')}
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Reset Filter
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                  <th className="px-4 py-2.5">ID RUP</th>
                  <th className="px-4 py-2.5">Paket Pekerjaan</th>
                  <th className="px-4 py-2.5">Rencana Pemilihan (SiRUP)</th>
                  <th className="px-4 py-2.5">Rencana Pelaksanaan (SiRUP)</th>
                  <th className="px-4 py-2.5">Realisasi Pelaksanaan</th>
                  <th className="px-4 py-2.5">Catatan Anomali Jadwal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredList.map(({ pkg, anomaly, exec }) => (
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
                    <td className="px-4 py-2.5 tabular-nums">
                      {formatTanggal(pkg.jadwalPemilihanMulai)} s.d. {formatTanggal(pkg.jadwalPemilihanSelesai)}
                    </td>
                    <td className="px-4 py-2.5 tabular-nums">
                      {formatTanggal(pkg.jadwalPelaksanaanMulai)} s.d. {formatTanggal(pkg.jadwalPelaksanaanSelesai)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                      {exec ? `${exec.statusPekerjaan} (${exec.progresFisik}% fisik)` : 'Data Belum Tersedia'}
                    </td>
                    <td className="px-4 py-2.5 max-w-sm text-amber-700 dark:text-amber-300">
                      {anomaly.detail.length > 0 ? anomaly.detail.join(' ') : 'Konsisten'}
                    </td>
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
