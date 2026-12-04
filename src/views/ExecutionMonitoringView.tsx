import React, { useMemo, useState } from 'react';
import { Plus, Upload } from 'lucide-react';
import { formatRupiah, formatTanggal } from '../shared/formatters.ts';
import { parseSpreadsheetFile } from '../utils/exportUtils.ts';
import type { DataMode, ExecutionRecord, RupPackage, UserRole } from '../shared/types.ts';

interface ExecutionMonitoringViewProps {
  packages: RupPackage[];
  executions: ExecutionRecord[];
  dataMode: DataMode;
  selectedYear: number;
  userRole: UserRole;
  userOpd?: string;
  onSaveExecution: (rec: ExecutionRecord) => Promise<void>;
  onSelectPackage: (pkg: RupPackage) => void;
}

export const ExecutionMonitoringView: React.FC<ExecutionMonitoringViewProps> = ({
  packages,
  executions,
  dataMode,
  selectedYear,
  userRole,
  userOpd,
  onSaveExecution,
  onSelectPackage,
}) => {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importMsg, setImportMsg] = useState('');

  const [form, setForm] = useState<Partial<ExecutionRecord>>({
    idRup: packages[0]?.idRup || '',
    namaPenyedia: '',
    nomorKontrak: '',
    tanggalKontrak: '',
    nilaiKontrak: 0,
    tanggalMulai: '',
    tanggalAkhir: '',
    progresFisik: 0,
    progresKeuangan: 0,
    statusPekerjaan: 'Dalam Pelaksanaan',
    addendumKontrak: 'Tidak Ada',
    statusPho: 'Belum',
    statusFho: 'Belum',
    jaminanPelaksanaan: 'Belum Terverifikasi',
    jaminanPemeliharaan: 'Belum Terverifikasi',
    permasalahan: '',
    sumberData: 'Input Manual Pelaksanaan',
  });

  const canEdit = ['SUPER_ADMIN', 'AUDITOR_APIP', 'PERANGKAT_DAERAH'].includes(userRole) && dataMode === 'RESMI';

  const mergedRows = useMemo(() => {
    const execMap = new Map(executions.map((e) => [`${e.tahunAnggaran}::${e.idRup}`, e]));
    return packages
      .map((pkg) => ({
        pkg,
        exec: execMap.get(`${pkg.tahunAnggaran}::${pkg.idRup}`) ?? null,
      }))
      .filter(({ exec }) => {
        if (statusFilter === 'ALL') return true;
        if (statusFilter === 'BELUM_TERSEDIA') return !exec || exec.statusPekerjaan === 'Data Belum Tersedia';
        return exec?.statusPekerjaan === statusFilter;
      });
  }, [packages, executions, statusFilter]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPkg = packages.find((p) => p.idRup === form.idRup);
    if (!targetPkg) return;
    setSaving(true);
    try {
      await onSaveExecution({
        id: `exec_${targetPkg.tahunAnggaran}_${targetPkg.idRup}`,
        idRup: targetPkg.idRup,
        tahunAnggaran: targetPkg.tahunAnggaran,
        namaOpd: targetPkg.namaOpd,
        namaPaket: targetPkg.namaPaket,
        namaPenyedia: form.namaPenyedia || '',
        nomorKontrak: form.nomorKontrak || '',
        tanggalKontrak: form.tanggalKontrak || '',
        nilaiKontrak: Number(form.nilaiKontrak) || 0,
        tanggalMulai: form.tanggalMulai || '',
        tanggalAkhir: form.tanggalAkhir || '',
        progresFisik: Number(form.progresFisik) || 0,
        progresKeuangan: Number(form.progresKeuangan) || 0,
        deviasiProgres: Number(((Number(form.progresFisik) || 0) - (Number(form.progresKeuangan) || 0)).toFixed(2)),
        statusPekerjaan: (form.statusPekerjaan as ExecutionRecord['statusPekerjaan']) || 'Dalam Pelaksanaan',
        addendumKontrak: form.addendumKontrak || 'Tidak Ada',
        statusPho: (form.statusPho as ExecutionRecord['statusPho']) || 'Belum',
        statusFho: (form.statusFho as ExecutionRecord['statusFho']) || 'Belum',
        jaminanPelaksanaan: (form.jaminanPelaksanaan as ExecutionRecord['jaminanPelaksanaan']) || 'Belum Terverifikasi',
        jaminanPemeliharaan: (form.jaminanPemeliharaan as ExecutionRecord['jaminanPemeliharaan']) || 'Belum Terverifikasi',
        permasalahan: form.permasalahan || '',
        sumberData: form.sumberData || 'Input Manual Pelaksanaan',
        updatedAt: new Date().toISOString().slice(0, 10),
        isSimulasi: false,
      });
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportMsg('');
    try {
      const rows = await parseSpreadsheetFile(file);
      let importedCount = 0;
      for (const r of rows) {
        const idRup = String(r['ID RUP'] || r['idRup'] || r['id_rup'] || '').trim();
        const pkg = packages.find((p) => p.idRup === idRup);
        if (!pkg) continue;
        const fisik = Number(r['Progres Fisik'] || r['progresFisik'] || 0);
        const keu = Number(r['Progres Keuangan'] || r['progresKeuangan'] || 0);
        await onSaveExecution({
          id: `exec_${pkg.tahunAnggaran}_${pkg.idRup}`,
          idRup: pkg.idRup,
          tahunAnggaran: pkg.tahunAnggaran,
          namaOpd: pkg.namaOpd,
          namaPaket: pkg.namaPaket,
          namaPenyedia: String(r['Nama Penyedia'] || r['namaPenyedia'] || ''),
          nomorKontrak: String(r['Nomor Kontrak'] || r['nomorKontrak'] || ''),
          tanggalKontrak: String(r['Tanggal Kontrak'] || r['tanggalKontrak'] || ''),
          nilaiKontrak: Number(String(r['Nilai Kontrak'] || r['nilaiKontrak'] || 0).replace(/[^0-9.-]/g, '')) || 0,
          tanggalMulai: String(r['Tanggal Mulai'] || r['tanggalMulai'] || ''),
          tanggalAkhir: String(r['Tanggal Akhir'] || r['tanggalAkhir'] || ''),
          progresFisik: fisik,
          progresKeuangan: keu,
          deviasiProgres: Number((fisik - keu).toFixed(2)),
          statusPekerjaan: (String(r['Status Pekerjaan'] || r['statusPekerjaan'] || 'Dalam Pelaksanaan') as ExecutionRecord['statusPekerjaan']),
          addendumKontrak: String(r['Addendum'] || r['addendumKontrak'] || 'Tidak Ada'),
          statusPho: (String(r['Status PHO'] || r['statusPho'] || 'Belum') as ExecutionRecord['statusPho']),
          statusFho: (String(r['Status FHO'] || r['statusFho'] || 'Belum') as ExecutionRecord['statusFho']),
          jaminanPelaksanaan: (String(r['Jaminan Pelaksanaan'] || 'Belum Terverifikasi') as ExecutionRecord['jaminanPelaksanaan']),
          jaminanPemeliharaan: (String(r['Jaminan Pemeliharaan'] || 'Belum Terverifikasi') as ExecutionRecord['jaminanPemeliharaan']),
          permasalahan: String(r['Permasalahan'] || r['permasalahan'] || ''),
          sumberData: `Impor Excel (${file.name})`,
          updatedAt: new Date().toISOString().slice(0, 10),
          isSimulasi: false,
        });
        importedCount++;
      }
      setImportMsg(`Berhasil mengimpor ${importedCount} data pelaksanaan kontrak yang cocok dengan RUP TA ${selectedYear}.`);
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : 'Gagal membaca file pelaksanaan.');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Modul pelaksanaan mengintegrasikan data SPSE, E-Katalog, kontrak, dan realisasi keuangan. Paket tanpa data kontrak resmi menampilkan status <strong>Data Belum Tersedia</strong> (tidak disimpulkan dari SiRUP).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter Status Pelaksanaan"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="ALL">Semua Paket</option>
              <option value="BELUM_TERSEDIA">Data Belum Tersedia</option>
              <option value="Dalam Pelaksanaan">Dalam Pelaksanaan</option>
              <option value="Terlambat">Terlambat</option>
              <option value="Selesai PHO">Selesai PHO</option>
              <option value="Selesai FHO">Selesai FHO</option>
            </select>

            {canEdit && (
              <>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                  <Upload className="h-3.5 w-3.5" />
                  Impor Excel Kontrak
                  <input type="file" accept=".xlsx,.xls,.csv,.json" onChange={handleImportFile} className="hidden" />
                </label>
                <button
                  type="button"
                  onClick={() => setShowForm((s) => !s)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Input Data Kontrak
                </button>
              </>
            )}
          </div>
        </div>
        {dataMode === 'SIMULASI' && (
          <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-300">
            Catatan: Anda sedang melihat DATA SIMULASI. Beralihlah ke Data Resmi (dan masuk sebagai Super Admin / Auditor / OPD) untuk menginput atau mengimpor data kontrak resmi.
          </p>
        )}
        {importMsg && (
          <p className="mt-2 text-xs font-medium text-blue-700 dark:text-blue-300">{importMsg}</p>
        )}
      </div>

      {showForm && canEdit && (
        <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Input / Pembaruan Data Pelaksanaan Kontrak</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="exec-pkg" className="block text-xs font-medium text-slate-700 dark:text-slate-300">Paket RUP</label>
              <select
                id="exec-pkg"
                value={form.idRup}
                onChange={(e) => setForm((f) => ({ ...f, idRup: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {packages
                  .filter((p) => userRole !== 'PERANGKAT_DAERAH' || !userOpd || p.namaOpd === userOpd)
                  .map((p) => (
                    <option key={p.id} value={p.idRup}>
                      [{p.idRup}] {p.namaPaket}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="exec-penyedia" className="block text-xs font-medium text-slate-700 dark:text-slate-300">Nama Penyedia</label>
              <input
                id="exec-penyedia"
                required
                value={form.namaPenyedia}
                onChange={(e) => setForm((f) => ({ ...f, namaPenyedia: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="exec-nokontrak" className="block text-xs font-medium text-slate-700 dark:text-slate-300">Nomor Kontrak</label>
              <input
                id="exec-nokontrak"
                required
                value={form.nomorKontrak}
                onChange={(e) => setForm((f) => ({ ...f, nomorKontrak: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="exec-tglkontrak" className="block text-xs font-medium text-slate-700 dark:text-slate-300">Tanggal Kontrak</label>
              <input
                id="exec-tglkontrak"
                type="date"
                value={form.tanggalKontrak}
                onChange={(e) => setForm((f) => ({ ...f, tanggalKontrak: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="exec-nilai" className="block text-xs font-medium text-slate-700 dark:text-slate-300">Nilai Kontrak (Rp)</label>
              <input
                id="exec-nilai"
                type="number"
                value={form.nilaiKontrak}
                onChange={(e) => setForm((f) => ({ ...f, nilaiKontrak: Number(e.target.value) }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="exec-fisik" className="block text-xs font-medium text-slate-700 dark:text-slate-300">Progres Fisik (%)</label>
              <input
                id="exec-fisik"
                type="number"
                min={0}
                max={100}
                step={0.1}
                value={form.progresFisik}
                onChange={(e) => setForm((f) => ({ ...f, progresFisik: Number(e.target.value) }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="exec-keu" className="block text-xs font-medium text-slate-700 dark:text-slate-300">Progres Keuangan (%)</label>
              <input
                id="exec-keu"
                type="number"
                min={0}
                max={100}
                step={0.1}
                value={form.progresKeuangan}
                onChange={(e) => setForm((f) => ({ ...f, progresKeuangan: Number(e.target.value) }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="exec-status" className="block text-xs font-medium text-slate-700 dark:text-slate-300">Status Pekerjaan</label>
              <select
                id="exec-status"
                value={form.statusPekerjaan}
                onChange={(e) => setForm((f) => ({ ...f, statusPekerjaan: e.target.value as ExecutionRecord['statusPekerjaan'] }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="Persiapan Kontrak">Persiapan Kontrak</option>
                <option value="Dalam Pelaksanaan">Dalam Pelaksanaan</option>
                <option value="Terlambat">Terlambat</option>
                <option value="Selesai PHO">Selesai PHO</option>
                <option value="Selesai FHO">Selesai FHO</option>
                <option value="Putus Kontrak">Putus Kontrak</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs">
              Batal
            </button>
            <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white">
              {saving ? 'Menyimpan...' : 'Simpan Pelaksanaan'}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1150px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                <th className="px-3 py-3">ID RUP &amp; Paket</th>
                <th className="px-3 py-3">Penyedia</th>
                <th className="px-3 py-3">No. &amp; Tgl Kontrak</th>
                <th className="px-3 py-3 text-right">Nilai Kontrak</th>
                <th className="px-3 py-3">Masa Pelaksanaan</th>
                <th className="px-3 py-3 text-right">Fisik / Keu / Deviasi</th>
                <th className="px-3 py-3">PHO / FHO</th>
                <th className="px-3 py-3">Jaminan (Pel/Pem)</th>
                <th className="px-3 py-3">Status &amp; Permasalahan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {mergedRows.map(({ pkg, exec }) => (
                <tr key={pkg.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-3 py-2.5 max-w-xs">
                    <div className="font-mono text-[11px] text-slate-500">{pkg.idRup}</div>
                    <button
                      type="button"
                      onClick={() => onSelectPackage(pkg)}
                      className="text-left font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {pkg.namaPaket}
                    </button>
                    <div className="text-[11px] text-slate-500">{pkg.namaOpd}</div>
                  </td>
                  {!exec || exec.statusPekerjaan === 'Data Belum Tersedia' ? (
                    <td colSpan={8} className="px-3 py-3 text-slate-500 dark:text-slate-400">
                      <span className="inline-block rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        Data Belum Tersedia
                      </span>
                      <span className="ml-2 text-[11px]">
                        Belum terdapat data kontrak/realisasi SPSE atau E-Katalog yang terhubung.
                      </span>
                    </td>
                  ) : (
                    <>
                      <td className="px-3 py-2.5 font-medium text-slate-800 dark:text-slate-200">{exec.namaPenyedia}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        <div>{exec.nomorKontrak}</div>
                        <div className="text-slate-500">{formatTanggal(exec.tanggalKontrak)}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium">
                        {formatRupiah(exec.nilaiKontrak)}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-[11px]">
                        {formatTanggal(exec.tanggalMulai)} s.d. {formatTanggal(exec.tanggalAkhir)}
                        {exec.addendumKontrak !== 'Tidak Ada' && (
                          <div className="text-amber-700 dark:text-amber-300">{exec.addendumKontrak}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        <div>{exec.progresFisik}% / {exec.progresKeuangan}%</div>
                        <div className={Math.abs(exec.deviasiProgres) >= 10 ? 'text-red-600 font-semibold' : 'text-slate-500'}>
                          Deviasi {exec.deviasiProgres}%
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px]">
                        PHO: {exec.statusPho}<br />FHO: {exec.statusFho}
                      </td>
                      <td className="px-3 py-2.5 text-[11px]">
                        <div>Pel: {exec.jaminanPelaksanaan}</div>
                        <div>Pem: {exec.jaminanPemeliharaan}</div>
                      </td>
                      <td className="px-3 py-2.5 max-w-xs">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${
                            exec.statusPekerjaan === 'Terlambat' || exec.statusPekerjaan === 'Putus Kontrak'
                              ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300'
                              : exec.statusPekerjaan.startsWith('Selesai')
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300'
                          }`}
                        >
                          {exec.statusPekerjaan}
                        </span>
                        {exec.permasalahan && (
                          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">{exec.permasalahan}</p>
                        )}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
