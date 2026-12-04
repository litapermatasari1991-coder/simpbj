import React, { useMemo, useState } from 'react';
import { Upload } from 'lucide-react';
import { formatRupiah } from '../shared/formatters.ts';
import { parseSpreadsheetFile } from '../utils/exportUtils.ts';
import type { DataMode, PokirProposal, RupPackage, UserRole } from '../shared/types.ts';

interface PokirMonitoringViewProps {
  pokirList: PokirProposal[];
  packages: RupPackage[];
  dataMode: DataMode;
  selectedYear: number;
  userRole: UserRole;
  onImportPokir: (items: PokirProposal[]) => Promise<void>;
  onSelectPackage: (pkg: RupPackage) => void;
}

export const PokirMonitoringView: React.FC<PokirMonitoringViewProps> = ({
  pokirList,
  packages,
  dataMode,
  selectedYear,
  userRole,
  onImportPokir,
  onSelectPackage,
}) => {
  const [opdFilter, setOpdFilter] = useState('ALL');
  const [kecamatanFilter, setKecamatanFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [msg, setMsg] = useState('');

  const canImport = ['SUPER_ADMIN', 'AUDITOR_APIP'].includes(userRole) && dataMode === 'RESMI';

  const rupMap = useMemo(() => new Map(packages.map((p) => [p.idRup, p])), [packages]);

  const opds = useMemo(() => Array.from(new Set(pokirList.map((p) => p.namaOpdPengampu))).sort(), [pokirList]);
  const kecamatans = useMemo(() => Array.from(new Set(pokirList.map((p) => p.kecamatan))).sort(), [pokirList]);

  // Duplicate & anomaly detection on official Pokir fields
  const analyzed = useMemo(() => {
    return pokirList.map((pokir) => {
      const matchedRup = pokir.idRupTerkait ? rupMap.get(pokir.idRupTerkait) : undefined;
      const duplicateNames = pokirList.filter(
        (other) =>
          other.idPokir !== pokir.idPokir &&
          other.namaUsulan.trim().toLowerCase() === pokir.namaUsulan.trim().toLowerCase()
      );
      const locationMismatch =
        pokir.verifikasiLapangan === 'Tidak Sesuai Lokasi' ||
        (matchedRup &&
          pokir.kecamatan &&
          matchedRup.kecamatan &&
          pokir.kecamatan.toLowerCase() !== matchedRup.kecamatan.toLowerCase());
      const budgetDelta =
        matchedRup && pokir.nilaiUsulan > 0
          ? ((matchedRup.paguAnggaran - pokir.nilaiUsulan) / pokir.nilaiUsulan) * 100
          : null;
      const nonCompliantInRup =
        Boolean(matchedRup) && (!pokir.sesuaiKamusUsulan || !pokir.sesuaiKewenangan || !pokir.sesuaiKetentuan);

      return {
        pokir,
        matchedRup,
        isDuplicate: duplicateNames.length > 0,
        locationMismatch,
        budgetDelta,
        nonCompliantInRup,
      };
    });
  }, [pokirList, rupMap]);

  const filtered = useMemo(() => {
    return analyzed.filter(({ pokir }) => {
      if (opdFilter !== 'ALL' && pokir.namaOpdPengampu !== opdFilter) return false;
      if (kecamatanFilter !== 'ALL' && pokir.kecamatan !== kecamatanFilter) return false;
      if (statusFilter !== 'ALL' && pokir.verifikasiAdministrasi !== statusFilter) return false;
      return true;
    });
  }, [analyzed, opdFilter, kecamatanFilter, statusFilter]);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMsg('');
    try {
      const rows = await parseSpreadsheetFile(file);
      const items: PokirProposal[] = rows
        .filter((r) => r['ID Pokir'] || r['idPokir'] || r['Nama Usulan'] || r['namaUsulan'])
        .map((r, idx) => ({
          id: `pokir_${selectedYear}_${idx}_${Date.now()}`,
          idPokir: String(r['ID Pokir'] || r['idPokir'] || `PKR-${selectedYear}-${idx + 1}`),
          tahunAnggaran: Number(r['Tahun'] || r['tahunAnggaran']) || selectedYear,
          namaPengusul: String(r['Nama Pengusul'] || r['namaPengusul'] || '-'),
          dapil: String(r['Dapil'] || r['dapil'] || '-'),
          kecamatan: String(r['Kecamatan'] || r['kecamatan'] || '-'),
          namaOpdPengampu: String(r['OPD Pengampu'] || r['namaOpdPengampu'] || '-'),
          namaUsulan: String(r['Nama Usulan'] || r['namaUsulan'] || '-'),
          jenisPekerjaan: String(r['Jenis Pekerjaan'] || r['jenisPekerjaan'] || 'Pekerjaan Konstruksi'),
          lokasiPekerjaan: String(r['Lokasi'] || r['lokasiPekerjaan'] || '-'),
          nilaiUsulan: Number(String(r['Nilai Usulan'] || r['nilaiUsulan'] || 0).replace(/[^0-9.-]/g, '')) || 0,
          paguAnggaran: Number(String(r['Pagu Anggaran'] || r['paguAnggaran'] || 0).replace(/[^0-9.-]/g, '')) || 0,
          idRupTerkait: String(r['ID RUP'] || r['idRupTerkait'] || ''),
          metodePengadaan: String(r['Metode'] || r['metodePengadaan'] || '-'),
          verifikasiAdministrasi: (String(r['Verifikasi Administrasi'] || 'Belum Diverifikasi') as PokirProposal['verifikasiAdministrasi']),
          verifikasiLapangan: (String(r['Verifikasi Lapangan'] || 'Belum Diverifikasi') as PokirProposal['verifikasiLapangan']),
          sesuaiKamusUsulan: String(r['Sesuai Kamus'] ?? 'ya').toLowerCase() !== 'tidak',
          sesuaiKewenangan: String(r['Sesuai Kewenangan'] ?? 'ya').toLowerCase() !== 'tidak',
          sesuaiKetentuan: String(r['Sesuai Ketentuan'] ?? 'ya').toLowerCase() !== 'tidak',
          statusPelaksanaan: String(r['Status Pelaksanaan'] || 'Terdaftar'),
          statusKontrak: String(r['Status Kontrak'] || 'Data Belum Tersedia'),
          catatanInspektorat: String(r['Catatan Inspektorat'] || ''),
          isSimulasi: false,
        }));
      if (items.length === 0) {
        setMsg('Tidak ditemukan baris Pokir yang valid pada file.');
        return;
      }
      await onImportPokir(items);
      setMsg(`Berhasil mengimpor dan mencocokkan ${items.length} usulan Pokir DPRD.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Gagal membaca file Excel Pokir.');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Usulan Pokir</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">{pokirList.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Nilai Usulan</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
            {formatRupiah(pokirList.reduce((s, p) => s + p.nilaiUsulan, 0), true)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Ketidaksesuaian Lokasi</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {analyzed.filter((a) => a.locationMismatch).length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tidak Memenuhi Kriteria di RUP</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-red-600 dark:text-red-400">
            {analyzed.filter((a) => a.nonCompliantInRup).length}
          </div>
        </div>
      </div>

      {/* Filters & Import */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter OPD Pengampu Pokir"
            value={opdFilter}
            onChange={(e) => setOpdFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value="ALL">Semua OPD Pengampu</option>
            {opds.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
          <select
            aria-label="Filter Kecamatan Pokir"
            value={kecamatanFilter}
            onChange={(e) => setKecamatanFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value="ALL">Semua Kecamatan</option>
            {kecamatans.map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>
          <select
            aria-label="Filter Status Verifikasi Pokir"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value="ALL">Semua Status Verifikasi</option>
            <option value="Memenuhi Syarat">Memenuhi Syarat</option>
            <option value="Perlu Perbaikan">Perlu Perbaikan</option>
            <option value="Tidak Memenuhi">Tidak Memenuhi</option>
          </select>
        </div>

        {canImport && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700">
            <Upload className="h-3.5 w-3.5" />
            Impor Excel Pokir DPRD
            <input type="file" accept=".xlsx,.xls,.csv,.json" onChange={handleImport} className="hidden" />
          </label>
        )}
      </div>

      {msg && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200">
          {msg}
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1200px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                <th className="px-3 py-3">ID Pokir &amp; Pengusul</th>
                <th className="px-3 py-3">Dapil / Kecamatan</th>
                <th className="px-3 py-3">Usulan Pekerjaan &amp; OPD</th>
                <th className="px-3 py-3 text-right">Nilai Usulan / Pagu RUP</th>
                <th className="px-3 py-3">ID RUP Terkait</th>
                <th className="px-3 py-3">Verifikasi Adm &amp; Lapangan</th>
                <th className="px-3 py-3">Kesesuaian (Kamus/Wewenang/Ketentuan)</th>
                <th className="px-3 py-3">Catatan Reviu Inspektorat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Belum ada data usulan Pokir DPRD yang terdata pada filter ini.
                  </td>
                </tr>
              ) : (
                filtered.map(({ pokir, matchedRup, locationMismatch, nonCompliantInRup, isDuplicate }) => (
                  <tr key={pokir.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2.5">
                      <div className="font-mono text-[11px] font-semibold text-slate-900 dark:text-white">{pokir.idPokir}</div>
                      <div className="text-slate-600 dark:text-slate-300">{pokir.namaPengusul}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div>{pokir.dapil}</div>
                      <div className="text-[11px] text-slate-500">Kec. {pokir.kecamatan}</div>
                    </td>
                    <td className="px-3 py-2.5 max-w-xs">
                      <div className="font-medium text-slate-900 dark:text-white">{pokir.namaUsulan}</div>
                      <div className="text-[11px] text-slate-500">{pokir.namaOpdPengampu} · {pokir.lokasiPekerjaan}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      <div>{formatRupiah(pokir.nilaiUsulan)}</div>
                      <div className="text-[11px] text-slate-500">RUP: {formatRupiah(pokir.paguAnggaran)}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums">
                      {matchedRup ? (
                        <button
                          type="button"
                          onClick={() => onSelectPackage(matchedRup)}
                          className="text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {matchedRup.idRup} ({matchedRup.metodePengadaan})
                        </button>
                      ) : (
                        <span>{pokir.idRupTerkait || 'Belum Tertaut'}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[11px]">
                      <div>Adm: <strong>{pokir.verifikasiAdministrasi}</strong></div>
                      <div className={locationMismatch ? 'text-red-600 font-semibold' : ''}>
                        Lap: {pokir.verifikasiLapangan}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[11px]">
                      <div>Kamus: {pokir.sesuaiKamusUsulan ? 'Ya' : 'Tidak'}</div>
                      <div>Wewenang: {pokir.sesuaiKewenangan ? 'Ya' : 'Tidak'}</div>
                      <div>Ketentuan: {pokir.sesuaiKetentuan ? 'Ya' : 'Tidak'}</div>
                      {(nonCompliantInRup || isDuplicate) && (
                        <div className="mt-1 font-semibold text-red-600 dark:text-red-400">
                          {nonCompliantInRup ? 'Indikasi: Tidak memenuhi kriteria namun masuk RUP' : 'Indikasi Duplikasi'}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 max-w-xs text-slate-600 dark:text-slate-300">
                      {pokir.catatanInspektorat || '-'}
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
