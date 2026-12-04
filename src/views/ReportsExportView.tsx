import React, { useState } from 'react';
import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { formatDateTime, formatRupiah } from '../shared/formatters.ts';
import { detectScheduleAnomalies, summarizeByOpd } from '../shared/riskEngine.ts';
import { exportToCsv, exportToExcel, exportToPdfReport } from '../utils/exportUtils.ts';
import { InspektoratLogoSlot, KarawangLogoSlot } from '../components/BrandCrests.tsx';
import type {
  AppSettings,
  AuditFinding,
  DataMode,
  PackageRiskAssessment,
  PokirProposal,
  RupChangeRecord,
  RupPackage,
  UserRole,
} from '../shared/types.ts';

interface ReportsExportViewProps {
  packages: RupPackage[];
  riskMap: Map<string, PackageRiskAssessment>;
  changes: RupChangeRecord[];
  pokirList: PokirProposal[];
  findings: AuditFinding[];
  settings: AppSettings;
  dataMode: DataMode;
  selectedYear: number;
  userRole: UserRole;
}

type ReportType =
  | 'MONITORING_KABUPATEN'
  | 'PER_OPD'
  | 'ANALISIS_RISIKO'
  | 'PEMECAHAN_PAKET'
  | 'PERUBAHAN_RUP'
  | 'POKIR_DPRD'
  | 'JADWAL_PENGADAAN'
  | 'TINDAK_LANJUT'
  | 'RINGKASAN_EKSEKUTIF';

export const ReportsExportView: React.FC<ReportsExportViewProps> = ({
  packages,
  riskMap,
  changes,
  pokirList,
  findings,
  settings,
  dataMode,
  selectedYear,
  userRole,
}) => {
  const [reportType, setReportType] = useState<ReportType>('RINGKASAN_EKSEKUTIF');
  const [selectedOpd, setSelectedOpd] = useState<string>('ALL');

  const opds = Array.from(new Set(packages.map((p) => p.namaOpd))).sort();
  const isConfidentialReport = reportType === 'TINDAK_LANJUT';
  const blockedConfidential = isConfidentialReport && userRole === 'PUBLIK';

  const buildReportData = (): {
    title: string;
    subtitle: string;
    columns: string[];
    rows: (string | number)[][];
    objectRows: Record<string, unknown>[];
    summaryLines: string[];
  } => {
    const filteredPkgs = selectedOpd === 'ALL' ? packages : packages.filter((p) => p.namaOpd === selectedOpd);
    const totalPagu = filteredPkgs.reduce((s, p) => s + p.paguAnggaran, 0);

    if (reportType === 'PER_OPD' || reportType === 'MONITORING_KABUPATEN') {
      const summaries = summarizeByOpd(filteredPkgs, riskMap);
      return {
        title:
          reportType === 'PER_OPD'
            ? `Laporan Monitoring Pengadaan Perangkat Daerah (TA ${selectedYear})`
            : `Laporan Monitoring Pengadaan Kabupaten Karawang (TA ${selectedYear})`,
        subtitle: `${summaries.length} Perangkat Daerah · ${filteredPkgs.length} Paket RUP`,
        columns: ['Perangkat Daerah', 'Jml Paket', 'Total Pagu (Rp)', 'Penyedia', 'Swakelola', 'Risiko Tinggi', 'Tingkat Risiko'],
        rows: summaries.map((s) => [
          s.namaOpd,
          s.jumlahPaket,
          formatRupiah(s.totalPagu),
          formatRupiah(s.paguPenyedia),
          formatRupiah(s.paguSwakelola),
          s.jumlahPaketBerisiko,
          s.tingkatRisiko,
        ]),
        objectRows: summaries.map((s) => ({
          'Perangkat Daerah': s.namaOpd,
          'Jumlah Paket': s.jumlahPaket,
          'Total Pagu': s.totalPagu,
          'Pagu Penyedia': s.paguPenyedia,
          'Pagu Swakelola': s.paguSwakelola,
          'Paket Risiko Tinggi': s.jumlahPaketBerisiko,
          'Tingkat Risiko': s.tingkatRisiko,
        })),
        summaryLines: [
          `Total Pagu RUP: ${formatRupiah(totalPagu)} pada ${filteredPkgs.length} paket pekerjaan.`,
        ],
      };
    }

    if (reportType === 'ANALISIS_RISIKO' || reportType === 'PEMECAHAN_PAKET') {
      const target = filteredPkgs
        .map((p) => ({ p, r: riskMap.get(`${p.tahunAnggaran}::${p.idRup}`) }))
        .filter((x) => {
          if (!x.r) return false;
          if (reportType === 'PEMECAHAN_PAKET') {
            return x.r.indikator.some((i) => i.kode === 'PEM-02' || i.kode === 'PEM-01');
          }
          return x.r.skor >= 26 || x.r.belumDapatDinilai;
        });

      return {
        title:
          reportType === 'PEMECAHAN_PAKET'
            ? `Laporan Indikasi Pemecahan Paket Pengadaan (TA ${selectedYear})`
            : `Laporan Analisis Risiko Pengadaan Barang dan Jasa (TA ${selectedYear})`,
        subtitle: `${target.length} paket teridentifikasi indikator awal`,
        columns: ['ID RUP', 'Perangkat Daerah', 'Nama Paket', 'Metode', 'Pagu (Rp)', 'Skor', 'Kategori', 'Indikator'],
        rows: target.map(({ p, r }) => [
          p.idRup,
          p.namaOpd,
          p.namaPaket,
          p.metodePengadaan,
          formatRupiah(p.paguAnggaran),
          r?.belumDapatDinilai ? 'N/A' : r?.skor ?? 0,
          r?.kategori || '-',
          r?.indikator.map((i) => i.nama).join('; ') || '-',
        ]),
        objectRows: target.map(({ p, r }) => ({
          'ID RUP': p.idRup,
          'Perangkat Daerah': p.namaOpd,
          'Nama Paket': p.namaPaket,
          Metode: p.metodePengadaan,
          Pagu: p.paguAnggaran,
          Skor: r?.belumDapatDinilai ? 'Belum Dapat Dinilai' : r?.skor ?? 0,
          Kategori: r?.kategori || '-',
          Indikator: r?.indikator.map((i) => `${i.kode}: ${i.nama}`).join('; ') || '-',
        })),
        summaryLines: [
          'Seluruh indikator merupakan peringatan dini awal untuk verifikasi APIP, bukan kesimpulan pelanggaran.',
        ],
      };
    }

    if (reportType === 'PERUBAHAN_RUP') {
      return {
        title: `Laporan Riwayat Perubahan RUP Kabupaten Karawang (TA ${selectedYear})`,
        subtitle: `${changes.length} perubahan terdeteksi antar snapshot`,
        columns: ['Tanggal', 'ID RUP', 'OPD', 'Paket', 'Jenis Perubahan', 'Nilai Awal', 'Nilai Terbaru', 'Selisih'],
        rows: changes.map((c) => [
          formatDateTime(c.tanggalTerdeteksi),
          c.idRup,
          c.namaOpd,
          c.namaPaket,
          c.jenisPerubahan,
          c.nilaiAwal,
          c.nilaiTerbaru,
          c.selisihNominal !== null ? formatRupiah(c.selisihNominal) : '-',
        ]),
        objectRows: changes.map((c) => ({
          Tanggal: c.tanggalTerdeteksi,
          'ID RUP': c.idRup,
          OPD: c.namaOpd,
          Paket: c.namaPaket,
          'Jenis Perubahan': c.jenisPerubahan,
          'Nilai Awal': c.nilaiAwal,
          'Nilai Terbaru': c.nilaiTerbaru,
          Selisih: c.selisihNominal ?? '-',
        })),
        summaryLines: [`Tercatat ${changes.length} perubahan pada database RUP tahun anggaran ${selectedYear}.`],
      };
    }

    if (reportType === 'POKIR_DPRD') {
      return {
        title: `Laporan Monitoring Pokok-Pokok Pikiran DPRD (TA ${selectedYear})`,
        subtitle: `${pokirList.length} usulan Pokir DPRD`,
        columns: ['ID Pokir', 'Pengusul', 'OPD Pengampu', 'Nama Usulan', 'ID RUP', 'Nilai Usulan', 'Verifikasi Adm', 'Lapangan'],
        rows: pokirList.map((p) => [
          p.idPokir,
          p.namaPengusul,
          p.namaOpdPengampu,
          p.namaUsulan,
          p.idRupTerkait || '-',
          formatRupiah(p.nilaiUsulan),
          p.verifikasiAdministrasi,
          p.verifikasiLapangan,
        ]),
        objectRows: pokirList.map((p) => ({
          'ID Pokir': p.idPokir,
          Pengusul: p.namaPengusul,
          Dapil: p.dapil,
          Kecamatan: p.kecamatan,
          'OPD Pengampu': p.namaOpdPengampu,
          'Nama Usulan': p.namaUsulan,
          'ID RUP': p.idRupTerkait,
          'Nilai Usulan': p.nilaiUsulan,
          'Verifikasi Administrasi': p.verifikasiAdministrasi,
          'Verifikasi Lapangan': p.verifikasiLapangan,
        })),
        summaryLines: [`Total Nilai Usulan Pokir: ${formatRupiah(pokirList.reduce((s, p) => s + p.nilaiUsulan, 0))}.`],
      };
    }

    if (reportType === 'JADWAL_PENGADAAN') {
      const schRows = filteredPkgs.map((p) => ({ p, a: detectScheduleAnomalies(p) }));
      return {
        title: `Laporan Monitoring Jadwal Pengadaan (TA ${selectedYear})`,
        subtitle: `${schRows.length} paket RUP`,
        columns: ['ID RUP', 'OPD', 'Paket', 'Rencana Pemilihan', 'Rencana Pelaksanaan', 'Catatan Anomali'],
        rows: schRows.map(({ p, a }) => [
          p.idRup,
          p.namaOpd,
          p.namaPaket,
          `${p.jadwalPemilihanMulai || '-'} s.d. ${p.jadwalPemilihanSelesai || '-'}`,
          `${p.jadwalPelaksanaanMulai || '-'} s.d. ${p.jadwalPelaksanaanSelesai || '-'}`,
          a.detail.join('; ') || 'Konsisten',
        ]),
        objectRows: schRows.map(({ p, a }) => ({
          'ID RUP': p.idRup,
          OPD: p.namaOpd,
          Paket: p.namaPaket,
          'Pemilihan Mulai': p.jadwalPemilihanMulai,
          'Pemilihan Selesai': p.jadwalPemilihanSelesai,
          'Pelaksanaan Mulai': p.jadwalPelaksanaanMulai,
          'Pelaksanaan Selesai': p.jadwalPelaksanaanSelesai,
          Anomali: a.detail.join('; ') || 'Konsisten',
        })),
        summaryLines: [`Jadwal berdasarkan rencana pada SiRUP, terpisah dari realisasi kontrak.`],
      };
    }

    if (reportType === 'TINDAK_LANJUT') {
      return {
        title: `Laporan Monitoring Tindak Lanjut Hasil Pengawasan (TA ${selectedYear})`,
        subtitle: `${findings.length} temuan pengawasan Inspektorat`,
        columns: ['No. Temuan', 'OPD', 'ID RUP', 'Permasalahan', 'Rekomendasi', 'Batas Waktu', 'Status'],
        rows: findings.map((f) => [
          f.nomorTemuan,
          f.namaOpd,
          f.idRup,
          f.uraianPermasalahan,
          f.rekomendasi,
          f.batasWaktu,
          f.statusTindakLanjut,
        ]),
        objectRows: findings.map((f) => ({
          'Nomor Temuan': f.nomorTemuan,
          OPD: f.namaOpd,
          'ID RUP': f.idRup,
          Paket: f.namaPaket,
          Permasalahan: f.uraianPermasalahan,
          Rekomendasi: f.rekomendasi,
          'Batas Waktu': f.batasWaktu,
          Status: f.statusTindakLanjut,
        })),
        summaryLines: [`Dokumen internal APIP — tidak untuk distribusi publik.`],
      };
    }

    // RINGKASAN_EKSEKUTIF
    const summaries = summarizeByOpd(filteredPkgs, riskMap);
    const highRisk = filteredPkgs.filter((p) => {
      const r = riskMap.get(`${p.tahunAnggaran}::${p.idRup}`);
      return r && !r.belumDapatDinilai && r.skor >= 51;
    }).length;
    return {
      title: `Ringkasan Eksekutif Pengawasan PBJ — Inspektur, Sekda & Bupati Karawang (TA ${selectedYear})`,
      subtitle: `${summaries.length} Perangkat Daerah · ${filteredPkgs.length} Paket RUP`,
      columns: ['Perangkat Daerah', 'Jml Paket', 'Total Pagu', 'Penyedia', 'Swakelola', 'Risiko Tinggi', 'Tingkat Risiko'],
      rows: summaries.slice(0, 10).map((s) => [
        s.namaOpd,
        s.jumlahPaket,
        formatRupiah(s.totalPagu),
        formatRupiah(s.paguPenyedia),
        formatRupiah(s.paguSwakelola),
        s.jumlahPaketBerisiko,
        s.tingkatRisiko,
      ]),
      objectRows: summaries.map((s) => ({
        'Perangkat Daerah': s.namaOpd,
        'Jumlah Paket': s.jumlahPaket,
        'Total Pagu': s.totalPagu,
        'Risiko Tinggi': s.jumlahPaketBerisiko,
        'Tingkat Risiko': s.tingkatRisiko,
      })),
      summaryLines: [
        `Total Anggaran RUP TA ${selectedYear}: ${formatRupiah(totalPagu)} (${filteredPkgs.length} paket pada ${summaries.length} OPD).`,
        `Paket dengan indikasi awal Risiko Tinggi / Sangat Tinggi: ${highRisk} paket (memerlukan verifikasi APIP).`,
        `Jumlah Usulan Pokir DPRD terpantau: ${pokirList.length} usulan.`,
      ],
    };
  };

  const report = buildReportData();

  return (
    <div className="space-y-5">
      {/* Config & Actions */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 no-print">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="rep-type" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Pilih Jenis Laporan Resmi
            </label>
            <select
              id="rep-type"
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportType)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="RINGKASAN_EKSEKUTIF">Ringkasan Eksekutif (Inspektur, Sekda, &amp; Bupati)</option>
              <option value="MONITORING_KABUPATEN">Laporan Monitoring Pengadaan Kabupaten Karawang</option>
              <option value="PER_OPD">Laporan Monitoring per Perangkat Daerah</option>
              <option value="ANALISIS_RISIKO">Laporan Analisis Risiko Pengadaan</option>
              <option value="PEMECAHAN_PAKET">Laporan Indikasi Pemecahan Paket</option>
              <option value="PERUBAHAN_RUP">Laporan Perubahan RUP</option>
              <option value="POKIR_DPRD">Laporan Monitoring Pokir DPRD</option>
              <option value="JADWAL_PENGADAAN">Laporan Monitoring Jadwal Pengadaan</option>
              <option value="TINDAK_LANJUT">Laporan Tindak Lanjut Hasil Pengawasan</option>
            </select>
          </div>
          <div>
            <label htmlFor="rep-opd" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Cakupan Perangkat Daerah
            </label>
            <select
              id="rep-opd"
              value={selectedOpd}
              onChange={(e) => setSelectedOpd(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="ALL">Seluruh Perangkat Daerah Kab. Karawang</option>
              {opds.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={blockedConfidential || report.objectRows.length === 0}
            onClick={() => exportToExcel(`${reportType}_${selectedYear}`, 'Laporan', report.objectRows)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-40"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Unduh Excel (.xlsx)
          </button>
          <button
            type="button"
            disabled={blockedConfidential || report.objectRows.length === 0}
            onClick={() => exportToCsv(`${reportType}_${selectedYear}`, report.objectRows)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <FileText className="h-4 w-4" />
            Unduh CSV
          </button>
          <button
            type="button"
            disabled={blockedConfidential || report.rows.length === 0}
            onClick={() =>
              exportToPdfReport({
                filename: `${reportType}_${selectedYear}`,
                title: report.title,
                subtitle: report.subtitle,
                settings,
                dataMode,
                columns: report.columns,
                rows: report.rows,
                summaryLines: report.summaryLines,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40"
          >
            <FileText className="h-4 w-4" />
            Unduh PDF (Kop Instansi)
          </button>
          <button
            type="button"
            disabled={blockedConfidential}
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <Printer className="h-4 w-4" />
            Cetak Laporan
          </button>
        </div>
      </div>

      {/* Printable Preview with Kop Instansi */}
      {blockedConfidential ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          Laporan Tindak Lanjut Hasil Pengawasan hanya tersedia untuk pengguna internal Inspektorat / Perangkat Daerah terautentikasi.
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          {/* Kop Instansi */}
          <div className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-4 dark:border-slate-600">
            <KarawangLogoSlot customUrl={settings.logoPemdaUrl} className="h-14 w-14 shrink-0" />
            <div className="text-center">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                {settings.namaPemda}
              </div>
              <div className="text-base font-bold uppercase text-slate-900 dark:text-white">
                {settings.namaInstansi}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{settings.alamatInstansi}</div>
            </div>
            <InspektoratLogoSlot customUrl={settings.logoInspektoratUrl} className="h-14 w-14 shrink-0" />
          </div>

          <div className="mt-5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{report.title}</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {report.subtitle} · Sumber: {dataMode === 'RESMI' ? 'Data Resmi SiRUP KLPP D98' : 'DATA SIMULASI DEMONSTRASI'} · Tanggal Penarikan: {formatDateTime(new Date().toISOString())}
            </p>
            {report.summaryLines.map((line, i) => (
              <p key={i} className="mt-1.5 text-xs text-slate-700 dark:text-slate-300">• {line}</p>
            ))}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {report.columns.map((col) => (
                    <th key={col} className="px-3 py-2 font-semibold">{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {report.rows.length === 0 ? (
                  <tr>
                    <td colSpan={report.columns.length} className="px-3 py-6 text-center text-slate-500">
                      Belum ada baris data untuk laporan ini.
                    </td>
                  </tr>
                ) : (
                  report.rows.slice(0, 30).map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 text-slate-700 dark:text-slate-300">{cell}</td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800">
            <p className="max-w-xl">
              Catatan Keterbatasan: Laporan ini disusun berdasarkan data yang tersedia pada sistem. Indikasi risiko merupakan hasil penyaringan parameter awal dan wajib melalui verifikasi oleh APIP.
            </p>
            <div className="text-right text-slate-800 dark:text-slate-200">
              <div>Karawang, {formatDateTime(new Date().toISOString()).split(',')[0]}</div>
              <div className="mt-8 font-semibold">{settings.namaInspektur}</div>
              <div>{settings.nipInspektur}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
