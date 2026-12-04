import type {
  ExecutionRecord,
  JenisPengadaan,
  MethodComplianceResult,
  MetodePengadaan,
  OpdSummary,
  PackageRiskAssessment,
  RiskCategory,
  RiskConfig,
  RiskIndicatorHit,
  RupChangeRecord,
  RupPackage,
  ScheduleAnomalyResult,
} from './types.ts';

export const DEFAULT_RISK_CONFIG: RiskConfig = {
  batasPengadaanLangsungBarangJasa: 200_000_000,
  batasPengadaanLangsungKonstruksi: 200_000_000,
  batasPengadaanLangsungKonsultansi: 100_000_000,
  persenMendekatiBatas: 90,
  ambangPerubahanPaguPersen: 20,
  batasWaktuPelaksanaanSingkatHari: 14,
  bulanAkhirTahunMulai: 10,
  ambangDeviasiProgresPersen: 10,
  bobotPerencanaan: 1.0,
  bobotPemilihan: 1.0,
  bobotPelaksanaan: 1.0,
  bobotPenganggaran: 1.0,
  ambangRisikoSedang: 26,
  ambangRisikoTinggi: 51,
  ambangRisikoSangatTinggi: 76,
};

export const RISK_DISCLAIMER =
  'Seluruh hasil deteksi merupakan indikasi awal berbasis parameter pengawasan untuk verifikasi lebih lanjut oleh APIP, bukan kesimpulan pelanggaran atau tindak pidana korupsi.';

const STOPWORDS_ID = new Set([
  'pengadaan',
  'pekerjaan',
  'belanja',
  'jasa',
  'barang',
  'kegiatan',
  'paket',
  'kabupaten',
  'karawang',
  'tahun',
  'anggaran',
  'dan',
  'di',
  'pada',
  'untuk',
  'kecamatan',
  'desa',
  'kelurahan',
  'daerah',
]);

function tokenizeKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS_ID.has(w));
}

function parseDateSafe(val: string | undefined | null): Date | null {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function diffDays(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

export function getMethodThreshold(jenis: JenisPengadaan, config: RiskConfig): number {
  if (jenis === 'Jasa Konsultansi') {
    return config.batasPengadaanLangsungKonsultansi;
  }
  if (jenis === 'Pekerjaan Konstruksi') {
    return config.batasPengadaanLangsungKonstruksi;
  }
  return config.batasPengadaanLangsungBarangJasa;
}

export function evaluateMethodCompliance(
  pkg: RupPackage,
  config: RiskConfig = DEFAULT_RISK_CONFIG
): MethodComplianceResult {
  if (!pkg.metodePengadaan || pkg.paguAnggaran <= 0 || pkg.jenisPengadaan === 'Tidak Tercantum') {
    return {
      status: 'Data Belum Lengkap',
      alasan: 'Metode pemilihan, jenis pengadaan, atau pagu anggaran belum tercantum lengkap pada RUP.',
      dasarPertimbangan: 'Kelengkapan data RUP sesuai pedoman pengisian SiRUP LKPP.',
    };
  }

  if (pkg.kategoriPengadaan === 'Swakelola' || pkg.metodePengadaan === 'Swakelola') {
    return {
      status: 'Sesuai Ketentuan Umum',
      alasan: 'Pengadaan dilaksanakan secara Swakelola.',
      dasarPertimbangan: 'Perlu verifikasi tipe Swakelola (Tipe I–IV) serta kesesuaian pelaksana dan RAB.',
    };
  }

  if (pkg.metodePengadaan === 'E-Purchasing') {
    return {
      status: 'Sesuai Ketentuan Umum',
      alasan: 'E-Purchasing melalui Katalog Elektronik dapat digunakan tanpa batasan pagu Rp200 juta sepanjang produk tayang dan memenuhi spesifikasi teknis.',
      dasarPertimbangan: 'Perpres 16/2018 jo. Perpres 12/2021 & regulasi Katalog Elektronik LKPP.',
    };
  }

  if (pkg.metodePengadaan === 'Penunjukan Langsung') {
    return {
      status: 'Perlu Verifikasi Pengecualian',
      alasan: 'Penunjukan Langsung diperbolehkan pada kondisi tertentu tanpa memandang batas pagu apabila memenuhi kriteria keadaan tertentu.',
      dasarPertimbangan: 'Pasal 38 ayat (5) Perpres 16/2018 jo. Perpres 12/2021 (darurat, penyedia tunggal, rahasia, dll.).',
    };
  }

  const batasPL = getMethodThreshold(pkg.jenisPengadaan, config);

  if (pkg.metodePengadaan === 'Pengadaan Langsung') {
    if (pkg.paguAnggaran > batasPL) {
      return {
        status: 'Indikasi Ketidaksesuaian',
        alasan: `Pagu paket ${pkg.jenisPengadaan} melebihi batas Pengadaan Langsung (${batasPL.toLocaleString('id-ID')}). Perlu verifikasi apakah terdapat perubahan pagu atau pengecualian ketentuan.`,
        dasarPertimbangan: 'Pasal 38 & Pasal 41 Perpres 16/2018 jo. Perpres 12/2021 tentang batasan nilai Pengadaan Langsung.',
      };
    }
    return {
      status: 'Sesuai Ketentuan Umum',
      alasan: `Pagu berada dalam batas Pengadaan Langsung untuk jenis ${pkg.jenisPengadaan}.`,
      dasarPertimbangan: 'Tetap perlu memastikan tidak terdapat pemecahan paket yang disengaja.',
    };
  }

  if (pkg.metodePengadaan === 'Tender' || pkg.metodePengadaan === 'Tender Cepat') {
    if (pkg.jenisPengadaan === 'Jasa Konsultansi') {
      return {
        status: 'Indikasi Ketidaksesuaian',
        alasan: 'Paket Jasa Konsultansi tercatat menggunakan metode Tender/Tender Cepat; umumnya Jasa Konsultansi di atas batas Pengadaan Langsung menggunakan metode Seleksi.',
        dasarPertimbangan: 'Pasal 41 Perpres 16/2018 jo. Perpres 12/2021 (Seleksi untuk Jasa Konsultansi).',
      };
    }
    return {
      status: 'Sesuai Ketentuan Umum',
      alasan: `Metode ${pkg.metodePengadaan} sesuai untuk pengadaan ${pkg.jenisPengadaan}.`,
      dasarPertimbangan: 'Perpres 16/2018 jo. Perpres 12/2021.',
    };
  }

  if (pkg.metodePengadaan === 'Seleksi') {
    if (pkg.jenisPengadaan !== 'Jasa Konsultansi') {
      return {
        status: 'Perlu Verifikasi Pengecualian',
        alasan: `Metode Seleksi tercatat untuk jenis ${pkg.jenisPengadaan}. Perlu klarifikasi kesesuaian klasifikasi jenis pengadaan pada RUP.`,
        dasarPertimbangan: 'Pasal 41 Perpres 16/2018 jo. Perpres 12/2021.',
      };
    }
    return {
      status: 'Sesuai Ketentuan Umum',
      alasan: 'Metode Seleksi sesuai untuk Jasa Konsultansi di atas batas Pengadaan Langsung.',
      dasarPertimbangan: 'Perpres 16/2018 jo. Perpres 12/2021.',
    };
  }

  return {
    status: 'Perlu Verifikasi Pengecualian',
    alasan: 'Metode tercatat sebagai Metode Lainnya dan memerlukan pemeriksaan dokumen perencanaan.',
    dasarPertimbangan: 'Perlu verifikasi PPK dan Bagian PBJ.',
  };
}

export function detectScheduleAnomalies(
  pkg: RupPackage,
  config: RiskConfig = DEFAULT_RISK_CONFIG,
  referenceDate: Date = new Date('2026-12-04T00:00:00Z')
): ScheduleAnomalyResult {
  const pemMulai = parseDateSafe(pkg.jadwalPemilihanMulai);
  const pemSelesai = parseDateSafe(pkg.jadwalPemilihanSelesai);
  const pelMulai = parseDateSafe(pkg.jadwalPelaksanaanMulai);
  const pelSelesai = parseDateSafe(pkg.jadwalPelaksanaanSelesai);
  const manMulai = parseDateSafe(pkg.jadwalPemanfaatanMulai);

  const jadwalBelumLengkap = !pemMulai || !pemSelesai || !pelMulai || !pelSelesai;
  const detail: string[] = [];

  if (jadwalBelumLengkap) {
    detail.push('Sebagian tanggal rencana pemilihan atau pelaksanaan belum terisi.');
  }

  const jadwalTerlewati = Boolean(pemSelesai && pemSelesai < referenceDate && pkg.tahunAnggaran <= referenceDate.getFullYear());
  if (jadwalTerlewati) {
    detail.push('Rencana jadwal pemilihan penyedia dalam RUP telah melewati tanggal referensi saat ini.');
  }

  const bulanPelSelesai = pelSelesai ? pelSelesai.getUTCMonth() + 1 : null;
  const bulanPemMulai = pemMulai ? pemMulai.getUTCMonth() + 1 : null;
  const konsentrasiAkhirTahun = Boolean(
    (bulanPemMulai && bulanPemMulai >= config.bulanAkhirTahunMulai) ||
      (bulanPelSelesai && bulanPelSelesai >= 12 && pelSelesai && pelSelesai.getUTCDate() >= 15)
  );
  if (konsentrasiAkhirTahun) {
    detail.push(`Jadwal pemilihan atau penyelesaian kontrak terkonsentrasi di akhir tahun (bulan ${config.bulanAkhirTahunMulai}–12).`);
  }

  const durasiPelaksanaanHari = pelMulai && pelSelesai ? diffDays(pelMulai, pelSelesai) : null;
  const pelaksanaanSingkat = Boolean(
    durasiPelaksanaanHari !== null && durasiPelaksanaanHari >= 0 && durasiPelaksanaanHari <= config.batasWaktuPelaksanaanSingkatHari
  );
  if (pelaksanaanSingkat) {
    detail.push(`Waktu pelaksanaan terencana relatif singkat (${durasiPelaksanaanHari} hari, batas <= ${config.batasWaktuPelaksanaanSingkatHari} hari).`);
  }

  const urutanTidakKonsisten = Boolean(
    (pemMulai && pemSelesai && pemSelesai < pemMulai) ||
      (pelMulai && pelSelesai && pelSelesai < pelMulai) ||
      (pemSelesai && pelMulai && pelMulai < pemSelesai) ||
      (pelSelesai && manMulai && manMulai < pelSelesai)
  );
  if (urutanTidakKonsisten) {
    detail.push('Urutan jadwal pemilihan, pelaksanaan, dan pemanfaatan tidak konsisten (tumpang tindih atau terbalik).');
  }

  return {
    jadwalTerlewati,
    jadwalBelumLengkap,
    konsentrasiAkhirTahun,
    pelaksanaanSingkat,
    urutanTidakKonsisten,
    durasiPelaksanaanHari,
    detail,
  };
}

export function categorizeRiskScore(score: number, config: RiskConfig = DEFAULT_RISK_CONFIG): RiskCategory {
  if (score >= config.ambangRisikoSangatTinggi) return 'Risiko Sangat Tinggi';
  if (score >= config.ambangRisikoTinggi) return 'Risiko Tinggi';
  if (score >= config.ambangRisikoSedang) return 'Risiko Sedang';
  return 'Risiko Rendah';
}

export function assessPackageRisk(
  pkg: RupPackage,
  sameYearPackages: RupPackage[],
  executionRecord?: ExecutionRecord | null,
  previousPackage?: RupPackage | null,
  config: RiskConfig = DEFAULT_RISK_CONFIG,
  referenceDate: Date = new Date('2026-12-04T00:00:00Z')
): PackageRiskAssessment {
  // Separate packages that cannot be scored due to missing foundational data
  const missingCore =
    !pkg.idRup ||
    !pkg.namaPaket?.trim() ||
    !pkg.paguAnggaran ||
    pkg.paguAnggaran <= 0 ||
    pkg.jenisPengadaan === 'Tidak Tercantum';

  if (missingCore) {
    return {
      idRup: pkg.idRup || pkg.id,
      tahunAnggaran: pkg.tahunAnggaran,
      skor: 0,
      kategori: 'Belum Dapat Dinilai',
      belumDapatDinilai: true,
      alasanBelumDinilai:
        'Data inti paket RUP (Pagu Anggaran, Jenis Pengadaan, atau Nama Paket) belum tersedia atau belum lengkap untuk dilakukan penilaian risiko.',
      indikator: [
        {
          kode: 'DATA-01',
          pilar: 'Risiko Perencanaan',
          nama: 'Data Inti RUP Belum Lengkap',
          bobot: 0,
          skor: 0,
          alasan: 'Paket dipisahkan dari kategori Risiko Rendah karena komponen pagu/jenis pengadaan belum lengkap.',
          sumberData: pkg.sumberData,
          rekomendasi: 'Minta Perangkat Daerah melengkapi data RUP pada SiRUP LKPP sebelum reviu APIP.',
        },
      ],
      disclaimer: RISK_DISCLAIMER,
    };
  }

  const hits: RiskIndicatorHit[] = [];
  const schedule = detectScheduleAnomalies(pkg, config, referenceDate);
  const methodCheck = evaluateMethodCompliance(pkg, config);

  // A. RISIKO PERENCANAAN
  if (schedule.jadwalBelumLengkap || !pkg.lokasiPekerjaan?.trim() || !pkg.program?.trim()) {
    hits.push({
      kode: 'PER-01',
      pilar: 'Risiko Perencanaan',
      nama: 'Informasi Paket Tidak Lengkap',
      bobot: config.bobotPerencanaan,
      skor: Math.round(12 * config.bobotPerencanaan),
      alasan: 'Jadwal, lokasi pekerjaan, atau informasi program/kegiatan belum terisi penuh.',
      sumberData: pkg.sumberData,
      rekomendasi: 'Verifikasi kelengkapan kertas kerja perencanaan RKA-SKPD dan DPA.',
    });
  }

  const duplicateMatch = sameYearPackages.find(
    (other) =>
      other.idRup !== pkg.idRup &&
      other.namaOpd === pkg.namaOpd &&
      other.namaPaket.trim().toLowerCase() === pkg.namaPaket.trim().toLowerCase() &&
      other.lokasiPekerjaan.trim().toLowerCase() === pkg.lokasiPekerjaan.trim().toLowerCase()
  );
  if (duplicateMatch) {
    hits.push({
      kode: 'PER-02',
      pilar: 'Risiko Perencanaan',
      nama: 'Indikasi Duplikasi Nama & Lokasi Pekerjaan',
      bobot: config.bobotPerencanaan,
      skor: Math.round(22 * config.bobotPerencanaan),
      alasan: `Nama paket dan lokasi identik dengan ID RUP ${duplicateMatch.idRup} pada Perangkat Daerah yang sama.`,
      sumberData: pkg.sumberData,
      rekomendasi: 'Konfirmasi kepada PPK dan TAPD guna memastikan tidak terjadi penganggaran ganda.',
    });
  }

  if (schedule.urutanTidakKonsisten) {
    hits.push({
      kode: 'PER-03',
      pilar: 'Risiko Perencanaan',
      nama: 'Urutan Jadwal Tidak Konsisten',
      bobot: config.bobotPerencanaan,
      skor: Math.round(15 * config.bobotPerencanaan),
      alasan: schedule.detail.join(' '),
      sumberData: pkg.sumberData,
      rekomendasi: 'Lakukan reviu linimasa pengadaan bersama PPK dan UKPBJ.',
    });
  }

  if (pkg.statusPengumuman !== 'Terumumkan') {
    hits.push({
      kode: 'PER-04',
      pilar: 'Risiko Perencanaan',
      nama: 'Status Pengumuman RUP Belum Terumumkan / Revisi',
      bobot: config.bobotPerencanaan,
      skor: Math.round(14 * config.bobotPerencanaan),
      alasan: `Status pengumuman RUP tercatat "${pkg.statusPengumuman}".`,
      sumberData: pkg.sumberData,
      rekomendasi: 'Dorong PA/KPA segera memfinalisasi dan mengumumkan paket di SiRUP.',
    });
  }

  if (previousPackage && previousPackage.paguAnggaran > 0) {
    const deltaPct =
      Math.abs(pkg.paguAnggaran - previousPackage.paguAnggaran) / previousPackage.paguAnggaran * 100;
    if (deltaPct >= config.ambangPerubahanPaguPersen) {
      hits.push({
        kode: 'PER-05',
        pilar: 'Risiko Perencanaan',
        nama: 'Perubahan Pagu Signifikan Antar Snapshot RUP',
        bobot: config.bobotPerencanaan,
        skor: Math.round(16 * config.bobotPerencanaan),
        alasan: `Perubahan pagu sebesar ${deltaPct.toFixed(1)}% dari snapshot sebelumnya.`,
        sumberData: 'Riwayat Snapshot RUP',
        rekomendasi: 'Periksa dokumen pergeseran/perubahan anggaran (DPA-P) dan kewajaran HPS.',
      });
    }
  }

  // B. RISIKO PEMILIHAN PENYEDIA
  const batasPL = getMethodThreshold(pkg.jenisPengadaan, config);
  if (pkg.metodePengadaan === 'Pengadaan Langsung') {
    const nearThresholdRatio = pkg.paguAnggaran / batasPL;
    if (nearThresholdRatio >= config.persenMendekatiBatas / 100 && nearThresholdRatio <= 1) {
      hits.push({
        kode: 'PEM-01',
        pilar: 'Risiko Pemilihan Penyedia',
        nama: 'Nilai Paket Mendekati Batas Pengadaan Langsung',
        bobot: config.bobotPemilihan,
        skor: Math.round(18 * config.bobotPemilihan),
        alasan: `Nilai pagu mencapai ${(nearThresholdRatio * 100).toFixed(1)}% dari batas Pengadaan Langsung (${batasPL.toLocaleString('id-ID')}).`,
        sumberData: pkg.sumberData,
        rekomendasi: 'Uji kewajaran HPS/RAB dan pastikan tidak ada pembatasan nilai buatan untuk menghindari tender/seleksi.',
      });
    }

    // Split package & concentration check within same OPD + jenisPengadaan + overlapping keywords
    const pkgTokens = new Set(tokenizeKeywords(pkg.namaPaket));
    const relatedDirectPackages = sameYearPackages.filter((other) => {
      if (other.idRup === pkg.idRup) return false;
      if (other.namaOpd !== pkg.namaOpd) return false;
      if (other.metodePengadaan !== 'Pengadaan Langsung') return false;
      if (other.jenisPengadaan !== pkg.jenisPengadaan) return false;
      const otherTokens = tokenizeKeywords(other.namaPaket);
      const overlap = otherTokens.filter((t) => pkgTokens.has(t));
      return overlap.length >= 2;
    });

    if (relatedDirectPackages.length >= 1) {
      const totalGabungan =
        pkg.paguAnggaran + relatedDirectPackages.reduce((acc, item) => acc + item.paguAnggaran, 0);
      if (totalGabungan > batasPL) {
        hits.push({
          kode: 'PEM-02',
          pilar: 'Risiko Pemilihan Penyedia',
          nama: 'Indikasi Pemecahan Paket / Potensi Konsolidasi',
          bobot: config.bobotPemilihan,
          skor: Math.round(26 * config.bobotPemilihan),
          alasan: `Ditemukan ${relatedDirectPackages.length} paket Pengadaan Langsung serupa di ${pkg.namaOpd} dengan total akumulasi Rp ${totalGabungan.toLocaleString('id-ID')} (> batas Rp ${batasPL.toLocaleString('id-ID')}).`,
          sumberData: pkg.sumberData,
          rekomendasi: 'Verifikasi apakah pekerjaan memiliki kesatuan sifat/lokasi/waktu yang seharusnya dikonsolidasikan melalui Tender/Seleksi/E-Purchasing.',
        });
      }
    }
  }

  if (methodCheck.status === 'Indikasi Ketidaksesuaian') {
    hits.push({
      kode: 'PEM-03',
      pilar: 'Risiko Pemilihan Penyedia',
      nama: 'Indikasi Ketidaksesuaian Metode Pemilihan',
      bobot: config.bobotPemilihan,
      skor: Math.round(24 * config.bobotPemilihan),
      alasan: methodCheck.alasan,
      sumberData: pkg.sumberData,
      rekomendasi: 'Lakukan reviu kesesuaian metode pemilihan dengan ketentuan Perpres 16/2018 jo. Perpres 12/2021.',
    });
  }

  if (schedule.konsentrasiAkhirTahun || schedule.pelaksanaanSingkat) {
    hits.push({
      kode: 'PEM-04',
      pilar: 'Risiko Pemilihan Penyedia',
      nama: 'Konsentrasi Akhir Tahun / Waktu Pelaksanaan Singkat',
      bobot: config.bobotPemilihan,
      skor: Math.round(14 * config.bobotPemilihan),
      alasan: [
        schedule.konsentrasiAkhirTahun ? 'Jadwal berada di penghujung tahun anggaran.' : '',
        schedule.pelaksanaanSingkat ? `Durasi pelaksanaan hanya ${schedule.durasiPelaksanaanHari} hari.` : '',
      ]
        .filter(Boolean)
        .join(' '),
      sumberData: pkg.sumberData,
      rekomendasi: 'Evaluasi kesiapan dokumen teknis dan mitigasi risiko putus kontrak lintas tahun.',
    });
  }

  // C. RISIKO PELAKSANAAN (hanya jika data pelaksanaan tersedia!)
  if (executionRecord && executionRecord.statusPekerjaan !== 'Data Belum Tersedia') {
    if (executionRecord.statusPekerjaan === 'Terlambat' || executionRecord.statusPekerjaan === 'Putus Kontrak') {
      hits.push({
        kode: 'PEL-01',
        pilar: 'Risiko Pelaksanaan',
        nama: 'Keterlambatan / Permasalahan Pelaksanaan Pekerjaan',
        bobot: config.bobotPelaksanaan,
        skor: Math.round(25 * config.bobotPelaksanaan),
        alasan: `Status pelaksanaan tercatat "${executionRecord.statusPekerjaan}". ${executionRecord.permasalahan || ''}`,
        sumberData: executionRecord.sumberData,
        rekomendasi: 'Periksa berita acara SCM (Show Cause Meeting), pengenaan denda keterlambatan, dan progres lapangan.',
      });
    }

    if (Math.abs(executionRecord.deviasiProgres) >= config.ambangDeviasiProgresPersen) {
      hits.push({
        kode: 'PEL-02',
        pilar: 'Risiko Pelaksanaan',
        nama: 'Deviasi Progres Fisik & Keuangan Signifikan',
        bobot: config.bobotPelaksanaan,
        skor: Math.round(16 * config.bobotPelaksanaan),
        alasan: `Fisik ${executionRecord.progresFisik}% vs Keuangan ${executionRecord.progresKeuangan}% (deviasi ${executionRecord.deviasiProgres.toFixed(1)}%).`,
        sumberData: executionRecord.sumberData,
        rekomendasi: 'Lakukan opname fisik lapangan dan pencocokan termijn pembayaran kontrak.',
      });
    }

    if (executionRecord.jaminanPelaksanaan === 'Belum Terverifikasi') {
      hits.push({
        kode: 'PEL-03',
        pilar: 'Risiko Pelaksanaan',
        nama: 'Jaminan Pelaksanaan Belum Terverifikasi',
        bobot: config.bobotPelaksanaan,
        skor: Math.round(12 * config.bobotPelaksanaan),
        alasan: 'Status jaminan pelaksanaan kontrak tercatat Belum Terverifikasi.',
        sumberData: executionRecord.sumberData,
        rekomendasi: 'Verifikasi keabsahan bank garansi / surety bond langsung ke penerbit jaminan.',
      });
    }
  }

  // D. RISIKO PENGANGGARAN (hanya jika pagu DPA pembanding tersedia!)
  if (pkg.paguDpaPembanding && pkg.paguDpaPembanding > 0) {
    const selisihDpaPct =
      Math.abs(pkg.paguAnggaran - pkg.paguDpaPembanding) / pkg.paguDpaPembanding * 100;
    if (selisihDpaPct >= 5) {
      hits.push({
        kode: 'ANG-01',
        pilar: 'Risiko Penganggaran',
        nama: 'Ketidaksesuaian Pagu RUP dengan DPA Pembanding',
        bobot: config.bobotPenganggaran,
        skor: Math.round(20 * config.bobotPenganggaran),
        alasan: `Pagu RUP Rp ${pkg.paguAnggaran.toLocaleString('id-ID')} berbeda ${selisihDpaPct.toFixed(1)}% dibanding DPA pembanding Rp ${pkg.paguDpaPembanding.toLocaleString('id-ID')}.`,
        sumberData: 'Pembanding DPA & SiRUP',
        rekomendasi: 'Lakukan rekonsiliasi data SIPD/DPA dan RUP pada Perangkat Daerah terkait.',
      });
    }
  }

  const rawScore = hits.reduce((sum, item) => sum + item.skor, 0);
  const clampedScore = Math.min(100, Math.max(0, rawScore));

  return {
    idRup: pkg.idRup,
    tahunAnggaran: pkg.tahunAnggaran,
    skor: clampedScore,
    kategori: categorizeRiskScore(clampedScore, config),
    belumDapatDinilai: false,
    indikator: hits,
    disclaimer: RISK_DISCLAIMER,
  };
}

export function computeRupDiff(
  oldPackages: RupPackage[],
  newPackages: RupPackage[],
  snapshotId: string,
  detectedAt: string,
  isSimulasi: boolean
): RupChangeRecord[] {
  const changes: RupChangeRecord[] = [];
  const oldMap = new Map<string, RupPackage>();
  const newMap = new Map<string, RupPackage>();

  for (const p of oldPackages) oldMap.set(`${p.tahunAnggaran}::${p.idRup}`, p);
  for (const p of newPackages) newMap.set(`${p.tahunAnggaran}::${p.idRup}`, p);

  let idx = 1;
  const nextId = () => `chg_${snapshotId}_${idx++}`;

  for (const [key, np] of newMap.entries()) {
    const op = oldMap.get(key);
    if (!op) {
      changes.push({
        id: nextId(),
        snapshotId,
        tanggalTerdeteksi: detectedAt,
        tahunAnggaran: np.tahunAnggaran,
        idRup: np.idRup,
        namaOpd: np.namaOpd,
        namaPaket: np.namaPaket,
        jenisPerubahan: 'Penambahan Paket Baru',
        nilaiAwal: 'Tidak Tercantum',
        nilaiTerbaru: `Rp ${np.paguAnggaran.toLocaleString('id-ID')}`,
        selisihNominal: np.paguAnggaran,
        persentasePerubahan: 100,
        isSimulasi,
      });
      continue;
    }

    if (op.namaPaket !== np.namaPaket) {
      changes.push({
        id: nextId(),
        snapshotId,
        tanggalTerdeteksi: detectedAt,
        tahunAnggaran: np.tahunAnggaran,
        idRup: np.idRup,
        namaOpd: np.namaOpd,
        namaPaket: np.namaPaket,
        jenisPerubahan: 'Perubahan Nama Paket',
        nilaiAwal: op.namaPaket,
        nilaiTerbaru: np.namaPaket,
        selisihNominal: null,
        persentasePerubahan: null,
        isSimulasi,
      });
    }

    if (op.paguAnggaran !== np.paguAnggaran) {
      const diff = np.paguAnggaran - op.paguAnggaran;
      const pct = op.paguAnggaran > 0 ? (diff / op.paguAnggaran) * 100 : 100;
      changes.push({
        id: nextId(),
        snapshotId,
        tanggalTerdeteksi: detectedAt,
        tahunAnggaran: np.tahunAnggaran,
        idRup: np.idRup,
        namaOpd: np.namaOpd,
        namaPaket: np.namaPaket,
        jenisPerubahan: 'Perubahan Pagu Anggaran',
        nilaiAwal: `Rp ${op.paguAnggaran.toLocaleString('id-ID')}`,
        nilaiTerbaru: `Rp ${np.paguAnggaran.toLocaleString('id-ID')}`,
        selisihNominal: diff,
        persentasePerubahan: Number(pct.toFixed(2)),
        isSimulasi,
      });
    }

    if (op.metodePengadaan !== np.metodePengadaan) {
      changes.push({
        id: nextId(),
        snapshotId,
        tanggalTerdeteksi: detectedAt,
        tahunAnggaran: np.tahunAnggaran,
        idRup: np.idRup,
        namaOpd: np.namaOpd,
        namaPaket: np.namaPaket,
        jenisPerubahan: 'Perubahan Metode Pengadaan',
        nilaiAwal: op.metodePengadaan,
        nilaiTerbaru: np.metodePengadaan,
        selisihNominal: null,
        persentasePerubahan: null,
        isSimulasi,
      });
    }

    if (
      op.jadwalPemilihanMulai !== np.jadwalPemilihanMulai ||
      op.jadwalPelaksanaanSelesai !== np.jadwalPelaksanaanSelesai
    ) {
      changes.push({
        id: nextId(),
        snapshotId,
        tanggalTerdeteksi: detectedAt,
        tahunAnggaran: np.tahunAnggaran,
        idRup: np.idRup,
        namaOpd: np.namaOpd,
        namaPaket: np.namaPaket,
        jenisPerubahan: 'Perubahan Jadwal',
        nilaiAwal: `${op.jadwalPemilihanMulai || '-'} s.d. ${op.jadwalPelaksanaanSelesai || '-'}`,
        nilaiTerbaru: `${np.jadwalPemilihanMulai || '-'} s.d. ${np.jadwalPelaksanaanSelesai || '-'}`,
        selisihNominal: null,
        persentasePerubahan: null,
        isSimulasi,
      });
    }

    if (op.sumberDana !== np.sumberDana) {
      changes.push({
        id: nextId(),
        snapshotId,
        tanggalTerdeteksi: detectedAt,
        tahunAnggaran: np.tahunAnggaran,
        idRup: np.idRup,
        namaOpd: np.namaOpd,
        namaPaket: np.namaPaket,
        jenisPerubahan: 'Perubahan Sumber Dana',
        nilaiAwal: op.sumberDana,
        nilaiTerbaru: np.sumberDana,
        selisihNominal: null,
        persentasePerubahan: null,
        isSimulasi,
      });
    }
  }

  for (const [key, op] of oldMap.entries()) {
    if (!newMap.has(key)) {
      changes.push({
        id: nextId(),
        snapshotId,
        tanggalTerdeteksi: detectedAt,
        tahunAnggaran: op.tahunAnggaran,
        idRup: op.idRup,
        namaOpd: op.namaOpd,
        namaPaket: op.namaPaket,
        jenisPerubahan: 'Paket Tidak Ditemukan',
        nilaiAwal: `Rp ${op.paguAnggaran.toLocaleString('id-ID')}`,
        nilaiTerbaru: 'Tidak Ditemukan pada Snapshot Terbaru',
        selisihNominal: -op.paguAnggaran,
        persentasePerubahan: -100,
        isSimulasi,
      });
    }
  }

  return changes;
}

export function normalizeMetode(raw: string | undefined | null): MetodePengadaan {
  const s = (raw || '').toLowerCase().trim();
  if (s.includes('swakelola')) return 'Swakelola';
  if (s.includes('e-purchasing') || s.includes('epurchasing') || s.includes('katalog')) return 'E-Purchasing';
  if (s.includes('tender cepat')) return 'Tender Cepat';
  if (s.includes('tender')) return 'Tender';
  if (s.includes('seleksi')) return 'Seleksi';
  if (s.includes('pengadaan langsung')) return 'Pengadaan Langsung';
  if (s.includes('penunjukan langsung')) return 'Penunjukan Langsung';
  return 'Metode Lainnya';
}

export function normalizeJenis(raw: string | undefined | null): JenisPengadaan {
  const s = (raw || '').toLowerCase().trim();
  if (s.includes('konstruksi')) return 'Pekerjaan Konstruksi';
  if (s.includes('konsultansi')) return 'Jasa Konsultansi';
  if (s.includes('jasa lainnya') || s === 'jasa') return 'Jasa Lainnya';
  if (s.includes('barang')) return 'Barang';
  return 'Tidak Tercantum';
}

export function parseAndDeduplicateRupRows(
  rawRows: Record<string, unknown>[],
  tahunDefault: number,
  sumberData: string
): { packages: RupPackage[]; duplicatesSkipped: number; invalidRows: number } {
  const seen = new Set<string>();
  const packages: RupPackage[] = [];
  let duplicatesSkipped = 0;
  let invalidRows = 0;

  const pick = (row: Record<string, unknown>, keys: string[]): string => {
    for (const k of keys) {
      for (const rk of Object.keys(row)) {
        if (rk.toLowerCase().replace(/[^a-z0-9]/g, '') === k.toLowerCase().replace(/[^a-z0-9]/g, '')) {
          const val = row[rk];
          if (val !== undefined && val !== null && String(val).trim() !== '') {
            return String(val).trim();
          }
        }
      }
    }
    return '';
  };

  for (let i = 0; i < rawRows.length; i++) {
    const r = rawRows[i];
    const idRup = pick(r, ['idRup', 'id_rup', 'kodeRup', 'kode_rup', 'kd_rup', 'id']);
    const namaPaket = pick(r, ['namaPaket', 'nama_paket', 'paket', 'namaPekerjaan']);
    if (!idRup || !namaPaket) {
      invalidRows++;
      continue;
    }

    const tahunRaw = Number(pick(r, ['tahunAnggaran', 'tahun_anggaran', 'tahun', 'ta'])) || tahunDefault;
    const dedupKey = `${tahunRaw}::${idRup}`;
    if (seen.has(dedupKey)) {
      duplicatesSkipped++;
      continue;
    }
    seen.add(dedupKey);

    const paguRawStr = pick(r, ['paguAnggaran', 'pagu_anggaran', 'pagu', 'jumlah_pagu', 'nilaiPagu']).replace(/[^0-9.-]/g, '');
    const paguAnggaran = Number(paguRawStr) || 0;
    const metodeRaw = pick(r, ['metodePengadaan', 'metode_pengadaan', 'metodePemilihan', 'metode_pemilihan', 'metode']);
    const kategoriRaw = pick(r, ['kategoriPengadaan', 'kategori_pengadaan', 'jenis', 'tipe']);
    const metodePengadaan = normalizeMetode(metodeRaw);
    const kategoriPengadaan =
      kategoriRaw.toLowerCase().includes('swakelola') || metodePengadaan === 'Swakelola'
        ? 'Swakelola'
        : 'Penyedia';

    const namaOpd = pick(r, ['namaOpd', 'nama_opd', 'satuanKerja', 'satker', 'perangkatDaerah', 'opd']) || 'Perangkat Daerah Tidak Tercantum';

    packages.push({
      id: `rup_${tahunRaw}_${idRup}`,
      idRup,
      tahunAnggaran: tahunRaw,
      namaOpd,
      namaPaket,
      program: pick(r, ['program', 'nama_program']) || '-',
      kegiatan: pick(r, ['kegiatan', 'nama_kegiatan']) || '-',
      subkegiatan: pick(r, ['subkegiatan', 'nama_subkegiatan']) || '-',
      paguAnggaran,
      sumberDana: pick(r, ['sumberDana', 'sumber_dana']) || 'APBD Kab. Karawang',
      jenisPengadaan: normalizeJenis(pick(r, ['jenisPengadaan', 'jenis_pengadaan', 'jenis'])),
      metodePengadaan,
      kategoriPengadaan,
      lokasiPekerjaan: pick(r, ['lokasiPekerjaan', 'lokasi_pekerjaan', 'lokasi']) || 'Kabupaten Karawang',
      kecamatan: pick(r, ['kecamatan']) || '',
      jadwalPemilihanMulai: pick(r, ['jadwalPemilihanMulai', 'tgl_awal_pemilihan', 'mulaiPemilihan']),
      jadwalPemilihanSelesai: pick(r, ['jadwalPemilihanSelesai', 'tgl_akhir_pemilihan', 'selesaiPemilihan']),
      jadwalPelaksanaanMulai: pick(r, ['jadwalPelaksanaanMulai', 'tgl_awal_kontrak', 'mulaiPelaksanaan']),
      jadwalPelaksanaanSelesai: pick(r, ['jadwalPelaksanaanSelesai', 'tgl_akhir_kontrak', 'selesaiPelaksanaan']),
      jadwalPemanfaatanMulai: pick(r, ['jadwalPemanfaatanMulai', 'mulaiPemanfaatan']),
      jadwalPemanfaatanSelesai: pick(r, ['jadwalPemanfaatanSelesai', 'selesaiPemanfaatan']),
      statusPengumuman:
        (pick(r, ['statusPengumuman', 'status_pengumuman']) as RupPackage['statusPengumuman']) || 'Terumumkan',
      tanggalPengumuman: pick(r, ['tanggalPengumuman', 'tgl_pengumuman']),
      tanggalPembaruan: pick(r, ['tanggalPembaruan', 'updated_at']) || new Date().toISOString().slice(0, 10),
      tautanSirup: pick(r, ['tautanSirup', 'url', 'link']) || `https://sirup.inaproc.id/sirup/rekap/klpd/D98`,
      sumberData,
      isSimulasi: false,
    });
  }

  return { packages, duplicatesSkipped, invalidRows };
}

export function summarizeByOpd(
  packages: RupPackage[],
  riskMap: Map<string, PackageRiskAssessment>
): OpdSummary[] {
  const byOpd = new Map<string, RupPackage[]>();
  for (const p of packages) {
    const arr = byOpd.get(p.namaOpd) ?? [];
    arr.push(p);
    byOpd.set(p.namaOpd, arr);
  }

  const summaries: OpdSummary[] = [];
  for (const [namaOpd, list] of byOpd.entries()) {
    let totalPagu = 0;
    let jumlahPenyedia = 0;
    let paguPenyedia = 0;
    let jumlahSwakelola = 0;
    let paguSwakelola = 0;
    let jumlahTender = 0;
    let jumlahPengadaanLangsung = 0;
    let jumlahEPurchasing = 0;
    let jumlahPaketBerisiko = 0;
    let sumRisk = 0;
    let scoredCount = 0;

    for (const p of list) {
      totalPagu += p.paguAnggaran;
      if (p.kategoriPengadaan === 'Swakelola') {
        jumlahSwakelola++;
        paguSwakelola += p.paguAnggaran;
      } else {
        jumlahPenyedia++;
        paguPenyedia += p.paguAnggaran;
      }
      if (p.metodePengadaan === 'Tender' || p.metodePengadaan === 'Tender Cepat') jumlahTender++;
      if (p.metodePengadaan === 'Pengadaan Langsung') jumlahPengadaanLangsung++;
      if (p.metodePengadaan === 'E-Purchasing') jumlahEPurchasing++;

      const risk = riskMap.get(`${p.tahunAnggaran}::${p.idRup}`);
      if (risk && !risk.belumDapatDinilai) {
        sumRisk += risk.skor;
        scoredCount++;
        if (risk.kategori === 'Risiko Tinggi' || risk.kategori === 'Risiko Sangat Tinggi') {
          jumlahPaketBerisiko++;
        }
      }
    }

    const avgRisk = scoredCount > 0 ? Math.round(sumRisk / scoredCount) : 0;
    const tingkatRisiko: RiskCategory =
      scoredCount === 0 ? 'Belum Dapat Dinilai' : categorizeRiskScore(avgRisk);

    summaries.push({
      namaOpd,
      jumlahPaket: list.length,
      totalPagu,
      jumlahPenyedia,
      paguPenyedia,
      jumlahSwakelola,
      paguSwakelola,
      jumlahTender,
      jumlahPengadaanLangsung,
      jumlahEPurchasing,
      jumlahPaketBerisiko,
      skorRisikoRataRata: avgRisk,
      tingkatRisiko,
    });
  }

  return summaries.sort((a, b) => b.totalPagu - a.totalPagu);
}
