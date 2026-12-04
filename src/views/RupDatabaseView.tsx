import React, { useMemo, useState } from 'react';
import { Download, ExternalLink, Search } from 'lucide-react';
import { formatRupiah, formatTanggal, isValidSafeUrl } from '../shared/formatters.ts';
import { exportToExcel } from '../utils/exportUtils.ts';
import { riskBadgeStyle } from '../components/PackageDetailDrawer.tsx';
import type { PackageRiskAssessment, RupPackage } from '../shared/types.ts';

interface RupDatabaseViewProps {
  packages: RupPackage[];
  riskMap: Map<string, PackageRiskAssessment>;
  selectedYear: number;
  onSelectPackage: (pkg: RupPackage) => void;
}

export const RupDatabaseView: React.FC<RupDatabaseViewProps> = ({
  packages,
  riskMap,
  selectedYear,
  onSelectPackage,
}) => {
  const [search, setSearch] = useState('');
  const [opdFilter, setOpdFilter] = useState('ALL');
  const [jenisFilter, setJenisFilter] = useState('ALL');
  const [metodeFilter, setMetodeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [minPagu, setMinPagu] = useState('');
  const [maxPagu, setMaxPagu] = useState('');
  const [sortBy, setSortBy] = useState<'pagu' | 'idRup' | 'skor'>('pagu');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const opdOptions = useMemo(
    () => Array.from(new Set(packages.map((p) => p.namaOpd))).sort(),
    [packages]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const min = minPagu ? Number(minPagu) : null;
    const max = maxPagu ? Number(maxPagu) : null;

    return packages
      .filter((p) => {
        if (opdFilter !== 'ALL' && p.namaOpd !== opdFilter) return false;
        if (jenisFilter !== 'ALL' && p.jenisPengadaan !== jenisFilter) return false;
        if (metodeFilter !== 'ALL' && p.metodePengadaan !== metodeFilter) return false;
        if (statusFilter !== 'ALL' && p.statusPengumuman !== statusFilter) return false;
        if (min !== null && p.paguAnggaran < min) return false;
        if (max !== null && p.paguAnggaran > max) return false;
        if (
          q &&
          !p.idRup.toLowerCase().includes(q) &&
          !p.namaPaket.toLowerCase().includes(q) &&
          !p.namaOpd.toLowerCase().includes(q) &&
          !p.lokasiPekerjaan.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'pagu') {
          return sortDir === 'asc' ? a.paguAnggaran - b.paguAnggaran : b.paguAnggaran - a.paguAnggaran;
        }
        if (sortBy === 'idRup') {
          return sortDir === 'asc' ? a.idRup.localeCompare(b.idRup) : b.idRup.localeCompare(a.idRup);
        }
        const sa = riskMap.get(`${a.tahunAnggaran}::${a.idRup}`)?.skor ?? -1;
        const sb = riskMap.get(`${b.tahunAnggaran}::${b.idRup}`)?.skor ?? -1;
        return sortDir === 'asc' ? sa - sb : sb - sa;
      });
  }, [packages, riskMap, search, opdFilter, jenisFilter, metodeFilter, statusFilter, minPagu, maxPagu, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-4">
      {/* Multi-column filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <label htmlFor="rup-search" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Pencarian (ID RUP / Nama / Lokasi)
            </label>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
              <input
                id="rup-search"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari paket RUP..."
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rup-opd-filter" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Perangkat Daerah
            </label>
            <select
              id="rup-opd-filter"
              value={opdFilter}
              onChange={(e) => {
                setOpdFilter(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="ALL">Semua Perangkat Daerah</option>
              {opdOptions.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rup-metode-filter" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Metode Pengadaan
            </label>
            <select
              id="rup-metode-filter"
              value={metodeFilter}
              onChange={(e) => {
                setMetodeFilter(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="ALL">Semua Metode</option>
              <option value="Tender">Tender</option>
              <option value="Tender Cepat">Tender Cepat</option>
              <option value="Seleksi">Seleksi</option>
              <option value="Pengadaan Langsung">Pengadaan Langsung</option>
              <option value="Penunjukan Langsung">Penunjukan Langsung</option>
              <option value="E-Purchasing">E-Purchasing</option>
              <option value="Swakelola">Swakelola</option>
              <option value="Metode Lainnya">Metode Lainnya</option>
            </select>
          </div>

          <div>
            <label htmlFor="rup-jenis-filter" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Jenis Pengadaan
            </label>
            <select
              id="rup-jenis-filter"
              value={jenisFilter}
              onChange={(e) => {
                setJenisFilter(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="ALL">Semua Jenis</option>
              <option value="Barang">Barang</option>
              <option value="Pekerjaan Konstruksi">Pekerjaan Konstruksi</option>
              <option value="Jasa Konsultansi">Jasa Konsultansi</option>
              <option value="Jasa Lainnya">Jasa Lainnya</option>
              <option value="Tidak Tercantum">Tidak Tercantum</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="rup-status" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Status Pengumuman
              </label>
              <select
                id="rup-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="mt-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="ALL">Semua Status</option>
                <option value="Terumumkan">Terumumkan</option>
                <option value="Belum Terumumkan">Belum Terumumkan</option>
                <option value="Revisi">Revisi</option>
              </select>
            </div>
            <div>
              <label htmlFor="rup-min-pagu" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Pagu Minimal (Rp)
              </label>
              <input
                id="rup-min-pagu"
                type="number"
                value={minPagu}
                onChange={(e) => setMinPagu(e.target.value)}
                placeholder="0"
                className="mt-1 w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="rup-max-pagu" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Pagu Maksimal (Rp)
              </label>
              <input
                id="rup-max-pagu"
                type="number"
                value={maxPagu}
                onChange={(e) => setMaxPagu(e.target.value)}
                placeholder="Tanpa batas"
                className="mt-1 w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              exportToExcel(
                `Database_RUP_Karawang_${selectedYear}`,
                'Database RUP',
                filtered.map((p) => ({
                  'ID RUP': p.idRup,
                  Tahun: p.tahunAnggaran,
                  'Perangkat Daerah': p.namaOpd,
                  'Nama Paket': p.namaPaket,
                  Pagu: p.paguAnggaran,
                  'Sumber Dana': p.sumberDana,
                  Jenis: p.jenisPengadaan,
                  Metode: p.metodePengadaan,
                  Lokasi: p.lokasiPekerjaan,
                  'Jadwal Pemilihan': `${p.jadwalPemilihanMulai} s.d. ${p.jadwalPemilihanSelesai}`,
                  'Jadwal Pelaksanaan': `${p.jadwalPelaksanaanMulai} s.d. ${p.jadwalPelaksanaanSelesai}`,
                  Status: p.statusPengumuman,
                  Risiko: riskMap.get(`${p.tahunAnggaran}::${p.idRup}`)?.kategori || 'Belum Dinilai',
                }))
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor Excel ({filtered.length})
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                <th className="px-3 py-3 font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('idRup');
                      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                    }}
                    className="hover:underline"
                  >
                    ID RUP
                  </button>
                </th>
                <th className="px-3 py-3 font-medium">TA</th>
                <th className="px-3 py-3 font-medium">Perangkat Daerah</th>
                <th className="px-3 py-3 font-medium">Nama Paket Pekerjaan</th>
                <th className="px-3 py-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('pagu');
                      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                    }}
                    className="hover:underline"
                  >
                    Pagu Anggaran
                  </button>
                </th>
                <th className="px-3 py-3 font-medium">Sumber Dana</th>
                <th className="px-3 py-3 font-medium">Jenis / Metode</th>
                <th className="px-3 py-3 font-medium">Lokasi</th>
                <th className="px-3 py-3 font-medium">Jadwal Pemilihan</th>
                <th className="px-3 py-3 font-medium">Status</th>
                <th className="px-3 py-3 font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('skor');
                      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                    }}
                    className="hover:underline"
                  >
                    Indikator Risiko
                  </button>
                </th>
                <th className="px-3 py-3 text-center font-medium">SiRUP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada paket RUP yang cocok dengan filter yang dipilih.
                  </td>
                </tr>
              ) : (
                paged.map((p) => {
                  const risk = riskMap.get(`${p.tahunAnggaran}::${p.idRup}`);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {p.idRup}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">{p.tahunAnggaran}</td>
                      <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">{p.namaOpd}</td>
                      <td className="px-3 py-2.5 max-w-xs">
                        <button
                          type="button"
                          onClick={() => onSelectPackage(p)}
                          className="text-left font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {p.namaPaket}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                        {p.paguAnggaran > 0 ? formatRupiah(p.paguAnggaran) : 'Belum Tercantum'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{p.sumberDana}</td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                        {p.jenisPengadaan} · {p.metodePengadaan}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{p.lokasiPekerjaan || '-'}</td>
                      <td className="px-3 py-2.5 tabular-nums text-slate-600 dark:text-slate-300">
                        {formatTanggal(p.jadwalPemilihanMulai)}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 dark:text-slate-200">{p.statusPengumuman}</td>
                      <td className="px-3 py-2.5">
                        <span className={`inline-block whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-medium ${riskBadgeStyle(risk?.kategori || '')}`}>
                          {risk?.belumDapatDinilai ? 'Belum Dapat Dinilai' : `${risk?.skor ?? 0} · ${risk?.kategori}`}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {isValidSafeUrl(p.tautanSirup) && (
                          <a
                            href={p.tautanSirup}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Buka SiRUP paket ${p.idRup}`}
                            className="inline-flex rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span>
            Menampilkan {paged.length} dari {filtered.length} paket
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
            >
              Sebelumnya
            </button>
            <span className="tabular-nums">
              Hal {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
