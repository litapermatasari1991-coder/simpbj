import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessPackageRisk,
  computeRupDiff,
  DEFAULT_RISK_CONFIG,
  detectScheduleAnomalies,
  evaluateMethodCompliance,
  parseAndDeduplicateRupRows,
} from './riskEngine.ts';
import type { RupPackage } from './types.ts';

function makePkg(overrides: Partial<RupPackage> = {}): RupPackage {
  return {
    id: 'rup_2027_1001',
    idRup: '1001',
    tahunAnggaran: 2027,
    namaOpd: 'Dinas Pekerjaan Umum dan Penataan Ruang',
    namaPaket: 'Rehabilitasi Jalan Lingkungan Kecamatan Klari',
    program: 'Program Penyelenggaraan Jalan',
    kegiatan: 'Penyelenggaraan Jalan Kabupaten',
    subkegiatan: 'Rehabilitasi Jalan',
    paguAnggaran: 185_000_000,
    sumberDana: 'APBD Kab. Karawang',
    jenisPengadaan: 'Pekerjaan Konstruksi',
    metodePengadaan: 'Pengadaan Langsung',
    kategoriPengadaan: 'Penyedia',
    lokasiPekerjaan: 'Kecamatan Klari',
    jadwalPemilihanMulai: '2027-02-01',
    jadwalPemilihanSelesai: '2027-02-20',
    jadwalPelaksanaanMulai: '2027-03-01',
    jadwalPelaksanaanSelesai: '2027-05-30',
    jadwalPemanfaatanMulai: '2027-06-01',
    jadwalPemanfaatanSelesai: '2027-12-31',
    statusPengumuman: 'Terumumkan',
    tanggalPembaruan: '2027-01-15',
    tautanSirup: 'https://sirup.inaproc.id/sirup/rekap/klpd/D98',
    sumberData: 'SiRUP LKPP D98',
    isSimulasi: true,
    ...overrides,
  };
}

test('separates Belum Dapat Dinilai from Risiko Rendah when core fields are missing', () => {
  const incomplete = makePkg({ paguAnggaran: 0, jenisPengadaan: 'Tidak Tercantum' });
  const assessment = assessPackageRisk(incomplete, [incomplete]);
  assert.equal(assessment.belumDapatDinilai, true);
  assert.equal(assessment.kategori, 'Belum Dapat Dinilai');
});

test('detects potential split package (pemecahan paket) when combined sum exceeds threshold', () => {
  const pkg1 = makePkg({
    id: 'rup_2027_1001',
    idRup: '1001',
    namaPaket: 'Pengadaan Alat Kesehatan Puskesmas Wilayah Utara Paket 1',
    jenisPengadaan: 'Barang',
    paguAnggaran: 195_000_000,
  });
  const pkg2 = makePkg({
    id: 'rup_2027_1002',
    idRup: '1002',
    namaPaket: 'Pengadaan Alat Kesehatan Puskesmas Wilayah Utara Paket 2',
    jenisPengadaan: 'Barang',
    paguAnggaran: 190_000_000,
  });
  const assessment = assessPackageRisk(pkg1, [pkg1, pkg2], null, null, DEFAULT_RISK_CONFIG, new Date('2027-01-20'));
  const hasSplitHit = assessment.indikator.some((i) => i.kode === 'PEM-02');
  const hasNearLimit = assessment.indikator.some((i) => i.kode === 'PEM-01');
  assert.equal(hasSplitHit, true);
  assert.equal(hasNearLimit, true);
  assert.ok(assessment.skor >= 40);
});

test('evaluates E-Purchasing above Rp200jt as compliant (does not blindly flag pagu)', () => {
  const ecat = makePkg({
    metodePengadaan: 'E-Purchasing',
    jenisPengadaan: 'Barang',
    paguAnggaran: 2_500_000_000,
  });
  const res = evaluateMethodCompliance(ecat);
  assert.equal(res.status, 'Sesuai Ketentuan Umum');

  const konsultansiOver = makePkg({
    metodePengadaan: 'Pengadaan Langsung',
    jenisPengadaan: 'Jasa Konsultansi',
    paguAnggaran: 150_000_000,
  });
  const res2 = evaluateMethodCompliance(konsultansiOver);
  assert.equal(res2.status, 'Indikasi Ketidaksesuaian');
});

test('detects schedule anomalies including passed schedule, short duration, and inconsistent sequence', () => {
  const badSchedule = makePkg({
    tahunAnggaran: 2026,
    jadwalPemilihanMulai: '2026-03-01',
    jadwalPemilihanSelesai: '2026-03-20',
    jadwalPelaksanaanMulai: '2026-03-10', // overlaps before selection ends!
    jadwalPelaksanaanSelesai: '2026-03-18', // 8 days!
  });
  const res = detectScheduleAnomalies(badSchedule, DEFAULT_RISK_CONFIG, new Date('2026-12-01'));
  assert.equal(res.jadwalTerlewati, true);
  assert.equal(res.pelaksanaanSingkat, true);
  assert.equal(res.urutanTidakKonsisten, true);
});

test('computes exact RUP snapshot diffs (added, removed, pagu delta, method change)', () => {
  const oldList = [
    makePkg({ idRup: '1001', paguAnggaran: 100_000_000, metodePengadaan: 'Pengadaan Langsung' }),
    makePkg({ idRup: '1002', namaPaket: 'Paket Lama Dihapus' }),
  ];
  const newList = [
    makePkg({ idRup: '1001', paguAnggaran: 250_000_000, metodePengadaan: 'Tender' }),
    makePkg({ idRup: '1003', namaPaket: 'Paket Baru Ditambahkan', paguAnggaran: 500_000_000 }),
  ];
  const diffs = computeRupDiff(oldList, newList, 'snap_1', '2026-12-04T00:00:00Z', false);
  assert.equal(diffs.some((d) => d.jenisPerubahan === 'Perubahan Pagu Anggaran' && d.selisihNominal === 150_000_000), true);
  assert.equal(diffs.some((d) => d.jenisPerubahan === 'Perubahan Metode Pengadaan'), true);
  assert.equal(diffs.some((d) => d.jenisPerubahan === 'Penambahan Paket Baru' && d.idRup === '1003'), true);
  assert.equal(diffs.some((d) => d.jenisPerubahan === 'Paket Tidak Ditemukan' && d.idRup === '1002'), true);
});

test('deduplicates imported RUP rows by (idRup, tahunAnggaran)', () => {
  const { packages, duplicatesSkipped } = parseAndDeduplicateRupRows(
    [
      { 'ID RUP': '9001', 'Nama Paket': 'Pengadaan Server', Pagu: '500000000', Tahun: 2027 },
      { 'ID RUP': '9001', 'Nama Paket': 'Pengadaan Server Duplikat', Pagu: '500000000', Tahun: 2027 },
      { 'ID RUP': '9001', 'Nama Paket': 'Pengadaan Server Tahun Lalu', Pagu: '450000000', Tahun: 2026 },
    ],
    2027,
    'Excel Upload'
  );
  assert.equal(packages.length, 2);
  assert.equal(duplicatesSkipped, 1);
});
