import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { formatDateTime, formatRupiah } from '../shared/formatters.ts';
import { exportToExcel } from '../utils/exportUtils.ts';
import type { RupChangeRecord } from '../shared/types.ts';

interface RupChangesViewProps {
  changes: RupChangeRecord[];
  selectedYear: number;
}

export const RupChangesView: React.FC<RupChangesViewProps> = ({ changes, selectedYear }) => {
  const [typeFilter, setTypeFilter] = useState('ALL');

  const filtered = useMemo(() => {
    return changes.filter((c) => typeFilter === 'ALL' || c.jenisPerubahan === typeFilter);
  }, [changes, typeFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter Jenis Perubahan RUP"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value="ALL">Semua Jenis Perubahan ({changes.length})</option>
            <option value="Penambahan Paket Baru">Penambahan Paket Baru</option>
            <option value="Paket Tidak Ditemukan">Paket Tidak Ditemukan</option>
            <option value="Perubahan Nama Paket">Perubahan Nama Paket</option>
            <option value="Perubahan Pagu Anggaran">Perubahan Pagu Anggaran</option>
            <option value="Perubahan Metode Pengadaan">Perubahan Metode Pengadaan</option>
            <option value="Perubahan Jadwal">Perubahan Jadwal</option>
            <option value="Perubahan Sumber Dana">Perubahan Sumber Dana</option>
          </select>
        </div>

        <button
          type="button"
          disabled={filtered.length === 0}
          onClick={() =>
            exportToExcel(
              `Riwayat_Perubahan_RUP_${selectedYear}`,
              'Perubahan RUP',
              filtered.map((c) => ({
                'Tanggal Terdeteksi': formatDateTime(c.tanggalTerdeteksi),
                Tahun: c.tahunAnggaran,
                'ID RUP': c.idRup,
                'Perangkat Daerah': c.namaOpd,
                'Nama Paket': c.namaPaket,
                'Jenis Perubahan': c.jenisPerubahan,
                'Nilai Awal': c.nilaiAwal,
                'Nilai Terbaru': c.nilaiTerbaru,
                'Selisih Nilai': c.selisihNominal ?? '-',
                'Persentase (%)': c.persentasePerubahan ?? '-',
              }))
            )
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          Ekspor Riwayat Perubahan
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                <th className="px-3 py-3">Waktu Terdeteksi</th>
                <th className="px-3 py-3">ID RUP</th>
                <th className="px-3 py-3">Paket &amp; Perangkat Daerah</th>
                <th className="px-3 py-3">Jenis Perubahan</th>
                <th className="px-3 py-3">Nilai Awal</th>
                <th className="px-3 py-3">Nilai Terbaru</th>
                <th className="px-3 py-3 text-right">Selisih &amp; %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Belum ada perubahan RUP yang tercatat antar snapshot pada tahun anggaran {selectedYear}.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2.5 tabular-nums text-slate-500">{formatDateTime(c.tanggalTerdeteksi)}</td>
                    <td className="px-3 py-2.5 font-mono tabular-nums">{c.idRup}</td>
                    <td className="px-3 py-2.5 max-w-xs">
                      <div className="font-medium text-slate-900 dark:text-white">{c.namaPaket}</div>
                      <div className="text-[11px] text-slate-500">{c.namaOpd}</div>
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-800 dark:text-slate-200">{c.jenisPerubahan}</td>
                    <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{c.nilaiAwal}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white">{c.nilaiTerbaru}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {c.selisihNominal !== null ? (
                        <span className={c.selisihNominal >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-red-600 dark:text-red-400'}>
                          {c.selisihNominal >= 0 ? '+' : ''}{formatRupiah(c.selisihNominal)}
                          {c.persentasePerubahan !== null ? ` (${c.persentasePerubahan}%)` : ''}
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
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
