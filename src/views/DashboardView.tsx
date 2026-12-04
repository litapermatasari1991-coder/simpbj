import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowUpRight, X } from 'lucide-react';
import { formatNumber, formatRupiah } from '../shared/formatters.ts';
import {
  DEFAULT_RISK_CONFIG,
  detectScheduleAnomalies,
  summarizeByOpd,
} from '../shared/riskEngine.ts';
import type {
  DataMode,
  PackageRiskAssessment,
  RiskConfig,
  RupPackage,
} from '../shared/types.ts';

interface DashboardViewProps {
  packages: RupPackage[];
  allPackagesAllYears: RupPackage[];
  riskMap: Map<string, PackageRiskAssessment>;
  selectedYear: number;
  dataMode: DataMode;
  riskConfig?: RiskConfig;
  onSelectPackage: (pkg: RupPackage) => void;
  onNavigateOpd: (namaOpd: string) => void;
}

const BULAN_LABEL = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];

const METHOD_COLORS: Record<string, string> = {
  Tender: '#2563EB',
  'Tender Cepat': '#3B82F6',
  Seleksi: '#0EA5E9',
  'E-Purchasing': '#10B981',
  'Pengadaan Langsung': '#F59E0B',
  'Penunjukan Langsung': '#F97316',
  Swakelola: '#0F172A',
  'Metode Lainnya': '#64748B',
};

const RISK_COLORS: Record<string, string> = {
  'Risiko Rendah': '#10B981',
  'Risiko Sedang': '#F59E0B',
  'Risiko Tinggi': '#EF4444',
  'Risiko Sangat Tinggi': '#991B1B',
  'Belum Dapat Dinilai': '#64748B',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  packages,
  allPackagesAllYears,
  riskMap,
  selectedYear,
  dataMode,
  riskConfig = DEFAULT_RISK_CONFIG,
  onSelectPackage,
  onNavigateOpd,
}) => {
  const [drilldown, setDrilldown] = useState<{ title: string; items: RupPackage[] } | null>(null);

  const priorPackages = useMemo(
    () => allPackagesAllYears.filter((p) => p.tahunAnggaran === selectedYear - 1),
    [allPackagesAllYears, selectedYear]
  );

  const kpi = useMemo(() => {
    const computeMetrics = (list: RupPackage[]) => {
      let totalPagu = 0;
      let paguPenyedia = 0;
      let paguSwakelola = 0;
      let countPl = 0;
      let countTender = 0;
      let countEpurchasing = 0;
      let countRisiko = 0;
      let countJadwalLewat = 0;
      let countBelumLengkap = 0;
      const opdSet = new Set<string>();

      for (const p of list) {
        totalPagu += p.paguAnggaran;
        opdSet.add(p.namaOpd);
        if (p.kategoriPengadaan === 'Swakelola') paguSwakelola += p.paguAnggaran;
        else paguPenyedia += p.paguAnggaran;

        if (p.metodePengadaan === 'Pengadaan Langsung') countPl++;
        if (p.metodePengadaan === 'Tender' || p.metodePengadaan === 'Tender Cepat') countTender++;
        if (p.metodePengadaan === 'E-Purchasing') countEpurchasing++;

        const risk = riskMap.get(`${p.tahunAnggaran}::${p.idRup}`);
        if (risk?.belumDapatDinilai) {
          countBelumLengkap++;
        } else if (risk && (risk.kategori === 'Risiko Tinggi' || risk.kategori === 'Risiko Sangat Tinggi' || risk.kategori === 'Risiko Sedang')) {
          countRisiko++;
        }

        const sch = detectScheduleAnomalies(p, riskConfig);
        if (sch.jadwalTerlewati) countJadwalLewat++;
        if (sch.jadwalBelumLengkap && !risk?.belumDapatDinilai) countBelumLengkap++;
      }

      return {
        totalPagu,
        totalPaket: list.length,
        jumlahOpd: opdSet.size,
        paguPenyedia,
        paguSwakelola,
        countPl,
        countTender,
        countEpurchasing,
        countRisiko,
        countJadwalLewat,
        countBelumLengkap,
      };
    };

    const cur = computeMetrics(packages);
    const prev = priorPackages.length > 0 ? computeMetrics(priorPackages) : null;
    const pctDelta = (a: number, b: number | undefined): number | null => {
      if (b === undefined || b === 0) return null;
      return Number((((a - b) / b) * 100).toFixed(1));
    };

    return {
      ...cur,
      deltaPagu: pctDelta(cur.totalPagu, prev?.totalPagu),
      deltaPaket: pctDelta(cur.totalPaket, prev?.totalPaket),
      deltaPenyedia: pctDelta(cur.paguPenyedia, prev?.paguPenyedia),
      deltaSwakelola: pctDelta(cur.paguSwakelola, prev?.paguSwakelola),
    };
  }, [packages, priorPackages, riskMap, riskConfig]);

  const opdChartData = useMemo(() => {
    const shortenOpd = (name: string): string => {
      const map: Record<string, string> = {
        'Dinas Pekerjaan Umum dan Penataan Ruang': 'Dinas PUPR',
        'Dinas Pendidikan, Pemuda dan Olahraga': 'Dinas Dikpora',
        'Dinas Lingkungan Hidup': 'Dinas Lingk. Hidup',
        'Dinas Perumahan Rakyat dan Kawasan Permukiman': 'Dinas PRKP',
        'RSUD Kabupaten Karawang': 'RSUD Karawang',
        'Dinas Komunikasi dan Informatika': 'Dinas Kominfo',
        'Dinas Pertanian dan Ketahanan Pangan': 'Dinas Pertanian',
      };
      if (map[name]) return map[name];
      const cleaned = name.replace(/^Dinas\s+/i, '').replace(/Kabupaten Karawang/gi, 'Karawang');
      return cleaned.length > 22 ? `${cleaned.slice(0, 20).trimEnd()}…` : cleaned;
    };
    return summarizeByOpd(packages, riskMap)
      .slice(0, 8)
      .map((s) => ({
        namaOpd: s.namaOpd,
        shortOpd: shortenOpd(s.namaOpd),
        totalPagu: s.totalPagu,
        jumlahPaket: s.jumlahPaket,
      }));
  }, [packages, riskMap]);

  const penyediaSwakelolaData = useMemo(() => {
    return [
      { name: 'Penyedia', value: kpi.paguPenyedia, color: '#2563EB' },
      { name: 'Swakelola', value: kpi.paguSwakelola, color: '#10B981' },
    ].filter((d) => d.value > 0);
  }, [kpi]);

  const metodeData = useMemo(() => {
    const map = new Map<string, { name: string; jumlah: number; pagu: number }>();
    for (const p of packages) {
      const cur = map.get(p.metodePengadaan) ?? { name: p.metodePengadaan, jumlah: 0, pagu: 0 };
      cur.jumlah += 1;
      cur.pagu += p.paguAnggaran;
      map.set(p.metodePengadaan, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.pagu - a.pagu);
  }, [packages]);

  const monthlyData = useMemo(() => {
    const months = BULAN_LABEL.map((bulan, idx) => ({ bulan, idx: idx + 1, jumlah: 0, pagu: 0 }));
    for (const p of packages) {
      const raw = p.jadwalPemilihanMulai || p.jadwalPelaksanaanMulai;
      if (!raw) continue;
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) continue;
      const m = d.getUTCMonth();
      months[m].jumlah += 1;
      months[m].pagu += p.paguAnggaran;
    }
    return months;
  }, [packages]);

  const jenisData = useMemo(() => {
    const map = new Map<string, { name: string; jumlah: number; pagu: number }>();
    for (const p of packages) {
      const cur = map.get(p.jenisPengadaan) ?? { name: p.jenisPengadaan, jumlah: 0, pagu: 0 };
      cur.jumlah += 1;
      cur.pagu += p.paguAnggaran;
      map.set(p.jenisPengadaan, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.pagu - a.pagu);
  }, [packages]);

  const riskChartData = useMemo(() => {
    const order = ['Risiko Sangat Tinggi', 'Risiko Tinggi', 'Risiko Sedang', 'Risiko Rendah', 'Belum Dapat Dinilai'];
    const map = new Map<string, number>();
    for (const k of order) map.set(k, 0);
    for (const p of packages) {
      const cat = riskMap.get(`${p.tahunAnggaran}::${p.idRup}`)?.kategori || 'Belum Dapat Dinilai';
      map.set(cat, (map.get(cat) ?? 0) + 1);
    }
    return order.map((name) => ({ name, jumlah: map.get(name) ?? 0 }));
  }, [packages, riskMap]);

  const yearlyComparisonData = useMemo(() => {
    const years = Array.from(new Set(allPackagesAllYears.map((p) => p.tahunAnggaran))).sort((a, b) => a - b);
    return years.map((yr) => {
      const list = allPackagesAllYears.filter((p) => p.tahunAnggaran === yr);
      return {
        tahun: String(yr),
        totalPagu: list.reduce((s, p) => s + p.paguAnggaran, 0),
        jumlahPaket: list.length,
      };
    });
  }, [allPackagesAllYears]);

  const heatmapRows = useMemo(() => {
    const opds = summarizeByOpd(packages, riskMap).slice(0, 7).map((o) => o.namaOpd);
    return opds.map((opd) => {
      const counts = Array(12).fill(0) as number[];
      for (const p of packages) {
        if (p.namaOpd !== opd) continue;
        const d = p.jadwalPemilihanMulai ? new Date(p.jadwalPemilihanMulai) : null;
        if (d && !Number.isNaN(d.getTime())) {
          counts[d.getUTCMonth()] += 1;
        }
      }
      return { opd, counts };
    });
  }, [packages, riskMap]);

  useEffect(() => {
    if (!drilldown) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrilldown(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drilldown]);

  if (packages.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Belum Ada Data {dataMode === 'RESMI' ? 'Resmi SiRUP' : 'Simulasi'} untuk Tahun Anggaran {selectedYear}
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600 dark:text-slate-400">
          {dataMode === 'RESMI'
            ? 'Basis data resmi Pemerintah Kabupaten Karawang belum memiliki paket RUP pada tahun anggaran ini. Silakan lakukan sinkronisasi SiRUP atau impor data Excel/CSV/JSON melalui menu Manajemen Data.'
            : 'Pilih tahun anggaran lain atau beralih ke mode Data Resmi.'}
        </p>
      </div>
    );
  }

  const kpiCards: {
    label: string;
    value: string;
    sub: string;
    delta?: number | null;
    onClick?: () => void;
    tone?: 'default' | 'danger' | 'warn' | 'emerald';
  }[] = [
    {
      label: 'Total Pagu RUP',
      value: formatRupiah(kpi.totalPagu, true),
      sub: formatRupiah(kpi.totalPagu),
      delta: kpi.deltaPagu,
    },
    {
      label: 'Total Paket Pengadaan',
      value: formatNumber(kpi.totalPaket),
      sub: `Tahun Anggaran ${selectedYear}`,
      delta: kpi.deltaPaket,
      onClick: () => setDrilldown({ title: `Seluruh Paket RUP TA ${selectedYear}`, items: packages }),
    },
    {
      label: 'Jumlah Perangkat Daerah',
      value: formatNumber(kpi.jumlahOpd),
      sub: 'OPD aktif tercatat pada RUP',
    },
    {
      label: 'Pagu Melalui Penyedia',
      value: formatRupiah(kpi.paguPenyedia, true),
      sub: `${kpi.totalPagu > 0 ? ((kpi.paguPenyedia / kpi.totalPagu) * 100).toFixed(1) : '0'}% dari total pagu`,
      delta: kpi.deltaPenyedia,
      onClick: () =>
        setDrilldown({
          title: 'Paket Pengadaan Melalui Penyedia',
          items: packages.filter((p) => p.kategoriPengadaan === 'Penyedia'),
        }),
    },
    {
      label: 'Pagu Melalui Swakelola',
      value: formatRupiah(kpi.paguSwakelola, true),
      sub: `${kpi.totalPagu > 0 ? ((kpi.paguSwakelola / kpi.totalPagu) * 100).toFixed(1) : '0'}% dari total pagu`,
      delta: kpi.deltaSwakelola,
      tone: 'emerald',
      onClick: () =>
        setDrilldown({
          title: 'Paket Pengadaan Melalui Swakelola',
          items: packages.filter((p) => p.kategoriPengadaan === 'Swakelola'),
        }),
    },
    {
      label: 'Paket Pengadaan Langsung',
      value: formatNumber(kpi.countPl),
      sub: 'Klik untuk lihat rincian',
      onClick: () =>
        setDrilldown({
          title: 'Paket Pengadaan Langsung',
          items: packages.filter((p) => p.metodePengadaan === 'Pengadaan Langsung'),
        }),
    },
    {
      label: 'Paket Tender / Tender Cepat',
      value: formatNumber(kpi.countTender),
      sub: 'Klik untuk lihat rincian',
      onClick: () =>
        setDrilldown({
          title: 'Paket Tender & Tender Cepat',
          items: packages.filter((p) => p.metodePengadaan === 'Tender' || p.metodePengadaan === 'Tender Cepat'),
        }),
    },
    {
      label: 'Paket E-Purchasing',
      value: formatNumber(kpi.countEpurchasing),
      sub: 'Katalog Elektronik',
      onClick: () =>
        setDrilldown({
          title: 'Paket E-Purchasing',
          items: packages.filter((p) => p.metodePengadaan === 'E-Purchasing'),
        }),
    },
    {
      label: 'Terindikasi Risiko (EWS)',
      value: formatNumber(kpi.countRisiko),
      sub: 'Sedang, Tinggi, Sangat Tinggi',
      tone: 'danger',
      onClick: () =>
        setDrilldown({
          title: 'Paket Terindikasi Risiko (EWS)',
          items: packages.filter((p) => {
            const r = riskMap.get(`${p.tahunAnggaran}::${p.idRup}`);
            return r && !r.belumDapatDinilai && r.skor >= riskConfig.ambangRisikoSedang;
          }),
        }),
    },
    {
      label: 'Jadwal Pemilihan Terlewati',
      value: formatNumber(kpi.countJadwalLewat),
      sub: 'Melewati tanggal rencana RUP',
      tone: 'warn',
      onClick: () =>
        setDrilldown({
          title: 'Paket dengan Jadwal Pemilihan Terlewati',
          items: packages.filter((p) => detectScheduleAnomalies(p, riskConfig).jadwalTerlewati),
        }),
    },
    {
      label: 'Data Belum Lengkap',
      value: formatNumber(kpi.countBelumLengkap),
      sub: 'Dipisahkan dari Risiko Rendah',
      tone: 'warn',
      onClick: () =>
        setDrilldown({
          title: 'Paket dengan Data Belum Lengkap',
          items: packages.filter((p) => {
            const r = riskMap.get(`${p.tahunAnggaran}::${p.idRup}`);
            return r?.belumDapatDinilai || detectScheduleAnomalies(p, riskConfig).jadwalBelumLengkap;
          }),
        }),
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <section aria-label="Indikator Utama Pengadaan">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {kpiCards.map((card) => {
            const interactive = Boolean(card.onClick);
            const valColor =
              card.tone === 'danger'
                ? 'text-red-600 dark:text-red-400'
                : card.tone === 'warn'
                  ? 'text-amber-600 dark:text-amber-400'
                  : card.tone === 'emerald'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-900 dark:text-white';

            const content = (
              <div className="flex h-full flex-col justify-between text-left">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</span>
                  {card.delta !== undefined && card.delta !== null && (
                    <span
                      className={`inline-flex items-center gap-0.5 text-[11px] font-mono tabular-nums ${
                        card.delta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {card.delta >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                      {Math.abs(card.delta)}% YoY
                    </span>
                  )}
                </div>
                <div className={`mt-2 text-xl font-bold tracking-tight tabular-nums ${valColor}`}>
                  {card.value}
                </div>
                <div className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">{card.sub}</div>
              </div>
            );

            return interactive ? (
              <button
                key={card.label}
                type="button"
                onClick={card.onClick}
                className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-blue-400 focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-700"
              >
                {content}
              </button>
            ) : (
              <div
                key={card.label}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                {content}
              </div>
            );
          })}
        </div>
      </section>

      {/* Row 1 Charts: Pagu per OPD & Donut Penyedia vs Swakelola */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Pagu Pengadaan per Perangkat Daerah (Top 8)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Klik batang grafik untuk membuka rincian paket perangkat daerah
              </p>
            </div>
          </div>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={opdChartData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatRupiah(Number(v), true)}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                />
                <YAxis
                  type="category"
                  dataKey="shortOpd"
                  width={132}
                  tick={{ fontSize: 11, fill: '#475569' }}
                />
                <Tooltip
                  formatter={(value) => [formatRupiah(Number(value)), 'Total Pagu']}
                  contentStyle={{ fontSize: '12px', borderRadius: '8px' }}
                />
                <Bar
                  dataKey="totalPagu"
                  fill="#2563EB"
                  radius={[0, 6, 6, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    const opd = (entry as unknown as { namaOpd?: string })?.namaOpd;
                    if (opd) {
                      setDrilldown({
                        title: `Paket RUP — ${opd}`,
                        items: packages.filter((p) => p.namaOpd === opd),
                      });
                    }
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Komposisi Penyedia vs Swakelola
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Klik segmen untuk melihat daftar paket
          </p>
          <div className="mt-2 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={penyediaSwakelolaData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                  cursor="pointer"
                  onClick={(entry) => {
                    const name = (entry as unknown as { name?: string })?.name;
                    if (name) {
                      setDrilldown({
                        title: `Paket Kategori ${name}`,
                        items: packages.filter((p) => p.kategoriPengadaan === name),
                      });
                    }
                  }}
                >
                  {penyediaSwakelolaData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(val) => formatRupiah(Number(val))} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
            {penyediaSwakelolaData.map((d) => (
              <div key={d.name} className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: d.color }} />
                  {d.name}
                </span>
                <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                  {formatRupiah(d.value, true)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2 Charts: Metode Pengadaan & Rencana Pengadaan per Bulan */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Komposisi Metode Pengadaan
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Distribusi nilai pagu berdasarkan metode pemilihan &amp; swakelola
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metodeData} margin={{ top: 4, right: 12, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} interval={0} angle={-15} textAnchor="end" height={48} />
                <YAxis width={78} tickFormatter={(v) => formatRupiah(Number(v), true)} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(value, _name, props) => [
                    `${formatRupiah(Number(value))} (${(props.payload as { jumlah: number }).jumlah} paket)`,
                    'Total Pagu',
                  ]}
                />
                <Bar
                  dataKey="pagu"
                  radius={[6, 6, 0, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    const name = (entry as unknown as { name?: string })?.name;
                    if (name) {
                      setDrilldown({
                        title: `Paket Metode ${name}`,
                        items: packages.filter((p) => p.metodePengadaan === name),
                      });
                    }
                  }}
                >
                  {metodeData.map((entry) => (
                    <Cell key={entry.name} fill={METHOD_COLORS[entry.name] || '#2563EB'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Rencana Pengadaan per Bulan (Jadwal Pemilihan)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Jumlah paket berdasarkan bulan rencana mulai pemilihan penyedia
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="bulan" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(value, _n, props) => [
                    `${value} paket (${formatRupiah((props.payload as { pagu: number }).pagu, true)})`,
                    'Rencana Pemilihan',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="jumlah"
                  stroke="#2563EB"
                  fill="#2563EB"
                  fillOpacity={0.15}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3 Charts: Jenis Pengadaan, Distribusi Risiko, Perbandingan Antar Tahun */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Jenis Pengadaan</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Barang, Konstruksi, Konsultansi, Jasa Lainnya</p>
          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={jenisData} margin={{ top: 4, right: 8, left: 0, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} interval={0} angle={-12} textAnchor="end" height={42} />
                <YAxis tickFormatter={(v) => formatRupiah(Number(v), true)} tick={{ fontSize: 10, fill: '#64748b' }} />
                <Tooltip formatter={(val) => formatRupiah(Number(val))} />
                <Bar
                  dataKey="pagu"
                  fill="#10B981"
                  radius={[6, 6, 0, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    const name = (entry as unknown as { name?: string })?.name;
                    if (name) {
                      setDrilldown({
                        title: `Paket Jenis Pengadaan: ${name}`,
                        items: packages.filter((p) => p.jenisPengadaan === name),
                      });
                    }
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Distribusi Tingkat Risiko Awal</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Indikasi awal EWS (Belum Dapat Dinilai terpisah)</p>
          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskChartData} margin={{ top: 4, right: 8, left: -16, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} interval={0} angle={-14} textAnchor="end" height={48} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                <Tooltip />
                <Bar
                  dataKey="jumlah"
                  radius={[6, 6, 0, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    const name = (entry as unknown as { name?: string })?.name;
                    if (name) {
                      setDrilldown({
                        title: `Paket Kategori ${name}`,
                        items: packages.filter(
                          (p) => (riskMap.get(`${p.tahunAnggaran}::${p.idRup}`)?.kategori || 'Belum Dapat Dinilai') === name
                        ),
                      });
                    }
                  }}
                >
                  {riskChartData.map((entry) => (
                    <Cell key={entry.name} fill={RISK_COLORS[entry.name] || '#64748B'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Perbandingan Antar Tahun</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Total pagu RUP tahun anggaran tersedia</p>
          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearlyComparisonData} margin={{ top: 4, right: 8, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="tahun" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tickFormatter={(v) => formatRupiah(Number(v), true)} tick={{ fontSize: 10, fill: '#64748b' }} />
                <Tooltip
                  formatter={(value, _n, props) => [
                    `${formatRupiah(Number(value))} (${(props.payload as { jumlahPaket: number }).jumlahPaket} paket)`,
                    'Total Pagu',
                  ]}
                />
                <Bar dataKey="totalPagu" fill="#0F172A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Heatmap Jadwal Pengadaan per Perangkat Daerah */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Heatmap Jadwal Pemilihan per Perangkat Daerah (TA {selectedYear})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Intensitas jumlah paket berdasarkan bulan rencana pemilihan. Klik sel atau nama OPD untuk rincian.
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-3 text-left font-medium">Perangkat Daerah</th>
                {BULAN_LABEL.map((b) => (
                  <th key={b} className="px-1.5 py-2 text-center font-medium">
                    {b}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {heatmapRows.map((row) => (
                <tr key={row.opd}>
                  <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-200">
                    <button
                      type="button"
                      onClick={() => onNavigateOpd(row.opd)}
                      className="text-left hover:text-blue-600 hover:underline dark:hover:text-blue-400"
                    >
                      {row.opd}
                    </button>
                  </td>
                  {row.counts.map((cnt, mIdx) => {
                    const tone =
                      cnt === 0
                        ? 'bg-slate-100 text-slate-400 dark:bg-slate-800/60 dark:text-slate-600'
                        : cnt === 1
                          ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200'
                          : cnt === 2
                            ? 'bg-blue-400 text-white dark:bg-blue-700'
                            : 'bg-blue-700 text-white dark:bg-blue-500';
                    return (
                      <td key={mIdx} className="p-1 text-center">
                        <button
                          type="button"
                          disabled={cnt === 0}
                          aria-label={`${row.opd} bulan ${BULAN_LABEL[mIdx]}: ${cnt} paket`}
                          onClick={() =>
                            setDrilldown({
                              title: `${row.opd} — Rencana Pemilihan ${BULAN_LABEL[mIdx]} ${selectedYear}`,
                              items: packages.filter((p) => {
                                if (p.namaOpd !== row.opd || !p.jadwalPemilihanMulai) return false;
                                const d = new Date(p.jadwalPemilihanMulai);
                                return !Number.isNaN(d.getTime()) && d.getUTCMonth() === mIdx;
                              }),
                            })
                          }
                          className={`mx-auto flex h-7 w-9 items-center justify-center rounded font-mono text-[11px] tabular-nums transition-opacity ${tone} ${
                            cnt > 0 ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
                          }`}
                        >
                          {cnt > 0 ? cnt : '-'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Drilldown Modal */}
      {drilldown && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drilldown-title"
        >
          <div className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 id="drilldown-title" className="text-base font-semibold text-slate-900 dark:text-white">
                  {drilldown.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {drilldown.items.length} paket · Total {formatRupiah(drilldown.items.reduce((s, p) => s + p.paguAnggaran, 0))}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrilldown(null)}
                aria-label="Tutup rincian grafik"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-5">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2 pr-3">ID RUP</th>
                    <th className="py-2 pr-3">Perangkat Daerah</th>
                    <th className="py-2 pr-3">Nama Paket</th>
                    <th className="py-2 pr-3">Metode</th>
                    <th className="py-2 pr-3 text-right">Pagu</th>
                    <th className="py-2 text-right">Skor Risiko</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {drilldown.items.map((p) => {
                    const risk = riskMap.get(`${p.tahunAnggaran}::${p.idRup}`);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">{p.idRup}</td>
                        <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300">{p.namaOpd}</td>
                        <td className="py-2.5 pr-3">
                          <button
                            type="button"
                            onClick={() => {
                              setDrilldown(null);
                              onSelectPackage(p);
                            }}
                            className="text-left font-medium text-blue-600 hover:underline dark:text-blue-400"
                          >
                            {p.namaPaket}
                          </button>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{p.metodePengadaan}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                          {formatRupiah(p.paguAnggaran)}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                          {risk?.belumDapatDinilai ? 'N/A' : `${risk?.skor ?? 0}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
