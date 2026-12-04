import React, { useMemo, useState } from 'react';
import { ArrowLeft, Download, Eye, Search } from 'lucide-react';
import { formatDateTime, formatNumber, formatRupiah } from '../shared/formatters.ts';
import { summarizeByOpd } from '../shared/riskEngine.ts';
import { exportToExcel } from '../utils/exportUtils.ts';
import { riskBadgeStyle } from '../components/PackageDetailDrawer.tsx';
import type {
  OpdNote,
  PackageRiskAssessment,
  RiskCategory,
  RupPackage,
  UserRole,
} from '../shared/types.ts';

interface OpdMonitoringViewProps {
  packages: RupPackage[];
  riskMap: Map<string, PackageRiskAssessment>;
  selectedYear: number;
  selectedOpd: string | null;
  onSelectOpd: (namaOpd: string | null) => void;
  onSelectPackage: (pkg: RupPackage) => void;
  opdNotes: OpdNote[];
  onAddOpdNote: (note: { namaOpd: string; kategori: OpdNote['kategori']; isiCatatan: string }) => Promise<void>;
  userRole: UserRole;
}

type SortKey = 'namaOpd' | 'jumlahPaket' | 'totalPagu' | 'jumlahPaketBerisiko' | 'skorRisikoRataRata';

export const OpdMonitoringView: React.FC<OpdMonitoringViewProps> = ({
  packages,
  riskMap,
  selectedYear,
  selectedOpd,
  onSelectOpd,
  onSelectPackage,
  opdNotes,
  onAddOpdNote,
  userRole,
}) => {
  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState<string>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('totalPagu');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [noteCategory, setNoteCategory] = useState<OpdNote['kategori']>('Catatan APIP');
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const summaries = useMemo(() => summarizeByOpd(packages, riskMap), [packages, riskMap]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summaries
      .filter((s) => {
        if (q && !s.namaOpd.toLowerCase().includes(q)) return false;
        if (riskFilter !== 'ALL' && s.tingkatRisiko !== (riskFilter as RiskCategory)) return false;
        return true;
      })
      .sort((a, b) => {
        const av = a[sortKey];
        const bv = b[sortKey];
        if (typeof av === 'string' && typeof bv === 'string') {
          return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
        }
        return sortDir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
      });
  }, [summaries, search, riskFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(k);
      setSortDir('desc');
    }
  };

  // === HALAMAN PROFIL PERANGKAT DAERAH ===
  if (selectedOpd) {
    const opdSummary = summaries.find((s) => s.namaOpd === selectedOpd);
    const opdPackages = packages.filter((p) => p.namaOpd === selectedOpd);
    const notesForOpd = opdNotes.filter((n) => n.namaOpd === selectedOpd);
    const canSeeNotes = userRole !== 'PUBLIK';

    const handleNoteSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!noteText.trim()) return;
      setSavingNote(true);
      try {
        await onAddOpdNote({ namaOpd: selectedOpd, kategori: noteCategory, isiCatatan: noteText.trim() });
        setNoteText('');
      } finally {
        setSavingNote(false);
      }
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectOpd(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Kembali ke Daftar OPD
            </button>
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{selectedOpd}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Profil Pengadaan Perangkat Daerah · Tahun Anggaran {selectedYear}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              exportToExcel(
                `Profil_PBJ_${selectedOpd.replace(/\s+/g, '_')}_${selectedYear}`,
                'Paket RUP',
                opdPackages.map((p) => ({
                  'ID RUP': p.idRup,
                  'Nama Paket': p.namaPaket,
                  'Jenis Pengadaan': p.jenisPengadaan,
                  Metode: p.metodePengadaan,
                  Pagu: p.paguAnggaran,
                  'Jadwal Pemilihan': `${p.jadwalPemilihanMulai} s.d. ${p.jadwalPemilihanSelesai}`,
                  'Status RUP': p.statusPengumuman,
                }))
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor Excel OPD
          </button>
        </div>

        {/* Ringkasan Anggaran OPD */}
        {opdSummary && (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Total Pagu RUP</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {formatRupiah(opdSummary.totalPagu, true)}
              </div>
              <div className="text-[11px] tabular-nums text-slate-500">{opdSummary.jumlahPaket} paket</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Penyedia</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-blue-600 dark:text-blue-400">
                {formatRupiah(opdSummary.paguPenyedia, true)}
              </div>
              <div className="text-[11px] tabular-nums text-slate-500">{opdSummary.jumlahPenyedia} paket</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Swakelola</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatRupiah(opdSummary.paguSwakelola, true)}
              </div>
              <div className="text-[11px] tabular-nums text-slate-500">{opdSummary.jumlahSwakelola} paket</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Tender / PL / E-Purch</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {opdSummary.jumlahTender} / {opdSummary.jumlahPengadaanLangsung} / {opdSummary.jumlahEPurchasing}
              </div>
              <div className="text-[11px] text-slate-500">Distribusi metode utama</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Tingkat Risiko Awal</div>
              <div className="mt-1.5 flex items-center gap-2">
                <span className={`rounded border px-2 py-0.5 text-xs font-medium ${riskBadgeStyle(opdSummary.tingkatRisiko)}`}>
                  {opdSummary.tingkatRisiko}
                </span>
              </div>
              <div className="mt-1 text-[11px] tabular-nums text-slate-500">
                {opdSummary.jumlahPaketBerisiko} paket terindikasi tinggi
              </div>
            </div>
          </div>
        )}

        {/* Daftar Paket OPD */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Daftar Paket RUP, Jadwal, dan Hasil Analisis Risiko
          </h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3">ID RUP</th>
                  <th className="py-2 pr-3">Nama Paket Pekerjaan</th>
                  <th className="py-2 pr-3">Jenis &amp; Metode</th>
                  <th className="py-2 pr-3">Jadwal Pemilihan</th>
                  <th className="py-2 pr-3 text-right">Pagu Anggaran</th>
                  <th className="py-2 text-right">Skor &amp; Kategori</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {opdPackages.map((p) => {
                  const r = riskMap.get(`${p.tahunAnggaran}::${p.idRup}`);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 font-mono tabular-nums">{p.idRup}</td>
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => onSelectPackage(p)}
                          className="text-left font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {p.namaPaket}
                        </button>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">
                        {p.jenisPengadaan} · {p.metodePengadaan}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums text-slate-600 dark:text-slate-300">
                        {p.jadwalPemilihanMulai || '-'} s.d. {p.jadwalPemilihanSelesai || '-'}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatRupiah(p.paguAnggaran)}
                      </td>
                      <td className="py-2.5 text-right">
                        <span className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${riskBadgeStyle(r?.kategori || '')}`}>
                          {r?.belumDapatDinilai ? 'Belum Dapat Dinilai' : `${r?.skor ?? 0} · ${r?.kategori}`}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Catatan Pengawasan Inspektorat */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Catatan Pengawasan Inspektorat Daerah
          </h3>
          {!canSeeNotes ? (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Catatan pengawasan internal Inspektorat bersifat terbatas untuk Auditor/APIP, Inspektur, dan Perangkat Daerah terkait. Silakan masuk akun untuk melihat atau menambahkan catatan/klarifikasi.
            </p>
          ) : (
            <div className="mt-3 space-y-4">
              {notesForOpd.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">Belum ada catatan pengawasan untuk Perangkat Daerah ini.</p>
              ) : (
                <div className="space-y-2.5">
                  {notesForOpd.map((n) => (
                    <div key={n.id} className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-900 dark:text-white">
                          {n.penulis} ({n.peranPenulis}) · {n.kategori}
                        </span>
                        <span className="tabular-nums">{formatDateTime(n.createdAt)}</span>
                      </div>
                      <p className="mt-1.5 text-slate-700 dark:text-slate-300">{n.isiCatatan}</p>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleNoteSubmit} className="space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
                <div className="flex flex-wrap gap-3">
                  <div className="w-56">
                    <label htmlFor="opd-note-cat" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Kategori Catatan
                    </label>
                    <select
                      id="opd-note-cat"
                      value={noteCategory}
                      onChange={(e) => setNoteCategory(e.target.value as OpdNote['kategori'])}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="Catatan APIP">Catatan APIP</option>
                      <option value="Reviu Perencanaan">Reviu Perencanaan</option>
                      <option value="Monitoring Pelaksanaan">Monitoring Pelaksanaan</option>
                      <option value="Klarifikasi OPD">Klarifikasi OPD</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="opd-note-text" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Tambah Catatan / Klarifikasi
                  </label>
                  <textarea
                    id="opd-note-text"
                    rows={2}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Tulis catatan hasil reviu pengawasan atau klarifikasi Perangkat Daerah..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingNote || !noteText.trim()}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingNote ? 'Menyimpan...' : 'Simpan Catatan'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              aria-label="Cari Perangkat Daerah"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama perangkat daerah..."
              className="w-64 rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <select
            aria-label="Filter Tingkat Risiko OPD"
            value={riskFilter}
            onChange={(e) => {
              setRiskFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value="ALL">Semua Tingkat Risiko</option>
            <option value="Risiko Sangat Tinggi">Risiko Sangat Tinggi</option>
            <option value="Risiko Tinggi">Risiko Tinggi</option>
            <option value="Risiko Sedang">Risiko Sedang</option>
            <option value="Risiko Rendah">Risiko Rendah</option>
            <option value="Belum Dapat Dinilai">Belum Dapat Dinilai</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() =>
            exportToExcel(
              `Monitoring_OPD_Karawang_${selectedYear}`,
              'Perangkat Daerah',
              filtered.map((s, idx) => ({
                No: idx + 1,
                'Nama Perangkat Daerah': s.namaOpd,
                'Jumlah Paket': s.jumlahPaket,
                'Total Pagu': s.totalPagu,
                'Paket Penyedia': s.jumlahPenyedia,
                'Pagu Penyedia': s.paguPenyedia,
                'Paket Swakelola': s.jumlahSwakelola,
                'Pagu Swakelola': s.paguSwakelola,
                'Paket Tender': s.jumlahTender,
                'Paket Pengadaan Langsung': s.jumlahPengadaanLangsung,
                'Paket E-Purchasing': s.jumlahEPurchasing,
                'Paket Terindikasi Risiko': s.jumlahPaketBerisiko,
                'Tingkat Risiko': s.tingkatRisiko,
              }))
            )
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <Download className="h-3.5 w-3.5" />
          Ekspor Excel
        </button>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                <th className="px-3 py-3 font-medium">No</th>
                <th className="px-3 py-3 font-medium">
                  <button type="button" onClick={() => toggleSort('namaOpd')} className="hover:underline">
                    Nama Perangkat Daerah
                  </button>
                </th>
                <th className="px-3 py-3 text-right font-medium">
                  <button type="button" onClick={() => toggleSort('jumlahPaket')} className="hover:underline">
                    Jml Paket
                  </button>
                </th>
                <th className="px-3 py-3 text-right font-medium">
                  <button type="button" onClick={() => toggleSort('totalPagu')} className="hover:underline">
                    Total Pagu
                  </button>
                </th>
                <th className="px-3 py-3 text-right font-medium">Pkt Penyedia</th>
                <th className="px-3 py-3 text-right font-medium">Pagu Penyedia</th>
                <th className="px-3 py-3 text-right font-medium">Pkt Swakelola</th>
                <th className="px-3 py-3 text-right font-medium">Pagu Swakelola</th>
                <th className="px-3 py-3 text-right font-medium">Tender</th>
                <th className="px-3 py-3 text-right font-medium">PL</th>
                <th className="px-3 py-3 text-right font-medium">E-Purch</th>
                <th className="px-3 py-3 text-right font-medium">
                  <button type="button" onClick={() => toggleSort('jumlahPaketBerisiko')} className="hover:underline">
                    Risiko
                  </button>
                </th>
                <th className="px-3 py-3 font-medium">Tingkat Risiko</th>
                <th className="px-3 py-3 text-center font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={14} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada perangkat daerah yang sesuai kriteria filter.
                  </td>
                </tr>
              ) : (
                paged.map((row, idx) => (
                  <tr key={row.namaOpd} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2.5 tabular-nums text-slate-500">{(page - 1) * pageSize + idx + 1}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white">
                      <button
                        type="button"
                        onClick={() => onSelectOpd(row.namaOpd)}
                        className="text-left text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {row.namaOpd}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatNumber(row.jumlahPaket)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                      {formatRupiah(row.totalPagu, true)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.jumlahPenyedia}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatRupiah(row.paguPenyedia, true)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.jumlahSwakelola}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatRupiah(row.paguSwakelola, true)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.jumlahTender}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.jumlahPengadaanLangsung}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.jumlahEPurchasing}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-red-600 dark:text-red-400">
                      {row.jumlahPaketBerisiko}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-block whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-medium ${riskBadgeStyle(row.tingkatRisiko)}`}>
                        {row.tingkatRisiko}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => onSelectOpd(row.namaOpd)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Eye className="h-3 w-3" />
                        Detail
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span>
            Menampilkan {paged.length} dari {filtered.length} perangkat daerah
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
