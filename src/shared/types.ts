export type DataMode = 'SIMULASI' | 'RESMI';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'INSPEKTUR'
  | 'AUDITOR_APIP'
  | 'PERANGKAT_DAERAH'
  | 'PUBLIK';

export type JenisPengadaan =
  | 'Barang'
  | 'Pekerjaan Konstruksi'
  | 'Jasa Konsultansi'
  | 'Jasa Lainnya'
  | 'Tidak Tercantum';

export type KategoriPengadaan = 'Penyedia' | 'Swakelola';

export type MetodePengadaan =
  | 'Tender'
  | 'Tender Cepat'
  | 'Seleksi'
  | 'Pengadaan Langsung'
  | 'Penunjukan Langsung'
  | 'E-Purchasing'
  | 'Swakelola'
  | 'Metode Lainnya';

export type RiskCategory =
  | 'Risiko Rendah'
  | 'Risiko Sedang'
  | 'Risiko Tinggi'
  | 'Risiko Sangat Tinggi'
  | 'Belum Dapat Dinilai';

export type RiskPillar =
  | 'Risiko Perencanaan'
  | 'Risiko Pemilihan Penyedia'
  | 'Risiko Pelaksanaan'
  | 'Risiko Penganggaran';

export type StatusTindakLanjut =
  | 'Belum ditindaklanjuti'
  | 'Dalam proses'
  | 'Telah ditindaklanjuti'
  | 'Belum sesuai rekomendasi'
  | 'Selesai diverifikasi';

export interface RupPackage {
  id: string;
  idRup: string;
  tahunAnggaran: number;
  namaOpd: string;
  namaPaket: string;
  program: string;
  kegiatan: string;
  subkegiatan: string;
  paguAnggaran: number;
  paguDpaPembanding?: number | null;
  sumberDana: string;
  jenisPengadaan: JenisPengadaan;
  metodePengadaan: MetodePengadaan;
  kategoriPengadaan: KategoriPengadaan;
  lokasiPekerjaan: string;
  kecamatan?: string;
  jadwalPemilihanMulai: string;
  jadwalPemilihanSelesai: string;
  jadwalPelaksanaanMulai: string;
  jadwalPelaksanaanSelesai: string;
  jadwalPemanfaatanMulai: string;
  jadwalPemanfaatanSelesai: string;
  statusPengumuman: 'Terumumkan' | 'Belum Terumumkan' | 'Revisi';
  tanggalPengumuman?: string;
  tanggalPembaruan: string;
  tautanSirup: string;
  sumberData: string;
  isSimulasi: boolean;
}

export interface ExecutionRecord {
  id: string;
  idRup: string;
  tahunAnggaran: number;
  namaOpd: string;
  namaPaket: string;
  namaPenyedia: string;
  nomorKontrak: string;
  tanggalKontrak: string;
  nilaiKontrak: number;
  tanggalMulai: string;
  tanggalAkhir: string;
  progresFisik: number;
  progresKeuangan: number;
  deviasiProgres: number;
  statusPekerjaan:
    | 'Data Belum Tersedia'
    | 'Persiapan Kontrak'
    | 'Dalam Pelaksanaan'
    | 'Selesai PHO'
    | 'Selesai FHO'
    | 'Terlambat'
    | 'Putus Kontrak';
  addendumKontrak: string;
  statusPho: 'Belum' | 'Sudah' | 'Tidak Berlaku' | 'Data Belum Tersedia';
  statusFho: 'Belum' | 'Sudah' | 'Tidak Berlaku' | 'Data Belum Tersedia';
  jaminanPelaksanaan: 'Terverifikasi' | 'Belum Terverifikasi' | 'Tidak Dipersyaratkan' | 'Data Belum Tersedia';
  jaminanPemeliharaan: 'Terverifikasi' | 'Belum Terverifikasi' | 'Tidak Dipersyaratkan' | 'Data Belum Tersedia';
  permasalahan: string;
  sumberData: string;
  updatedAt: string;
  isSimulasi: boolean;
}

export interface PokirProposal {
  id: string;
  idPokir: string;
  tahunAnggaran: number;
  namaPengusul: string;
  dapil: string;
  kecamatan: string;
  namaOpdPengampu: string;
  namaUsulan: string;
  jenisPekerjaan: string;
  lokasiPekerjaan: string;
  nilaiUsulan: number;
  paguAnggaran: number;
  idRupTerkait: string;
  metodePengadaan: string;
  verifikasiAdministrasi: 'Memenuhi Syarat' | 'Perlu Perbaikan' | 'Tidak Memenuhi' | 'Belum Diverifikasi';
  verifikasiLapangan: 'Sesuai' | 'Tidak Sesuai Lokasi' | 'Belum Diverifikasi';
  sesuaiKamusUsulan: boolean;
  sesuaiKewenangan: boolean;
  sesuaiKetentuan: boolean;
  statusPelaksanaan: string;
  statusKontrak: string;
  catatanInspektorat: string;
  isSimulasi: boolean;
}

export interface SupportingDocMeta {
  id: string;
  nama: string;
  ukuran: number;
  tipe: string;
  tanggalUnggah: string;
  pengunggah: string;
  dataUrl?: string;
}

export interface StatusHistoryEntry {
  tanggal: string;
  statusSebelumnya: StatusTindakLanjut | 'Baru';
  statusBaru: StatusTindakLanjut;
  oleh: string;
  catatan: string;
}

export interface AuditFinding {
  id: string;
  nomorTemuan: string;
  tahunAnggaran: number;
  namaOpd: string;
  idRup: string;
  namaPaket: string;
  uraianPermasalahan: string;
  kriteriaDasarHukum: string;
  penyebab: string;
  akibatRisiko: string;
  rekomendasi: string;
  penanggungJawab: string;
  batasWaktu: string;
  dokumenPendukung: SupportingDocMeta[];
  statusTindakLanjut: StatusTindakLanjut;
  catatanAuditor: string;
  riwayatStatus: StatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  isSimulasi: boolean;
}

export interface OpdNote {
  id: string;
  namaOpd: string;
  tahunAnggaran: number;
  penulis: string;
  peranPenulis: string;
  kategori: 'Reviu Perencanaan' | 'Monitoring Pelaksanaan' | 'Klarifikasi OPD' | 'Catatan APIP';
  isiCatatan: string;
  createdAt: string;
}

export interface RiskConfig {
  batasPengadaanLangsungBarangJasa: number;
  batasPengadaanLangsungKonstruksi: number;
  batasPengadaanLangsungKonsultansi: number;
  persenMendekatiBatas: number;
  ambangPerubahanPaguPersen: number;
  batasWaktuPelaksanaanSingkatHari: number;
  bulanAkhirTahunMulai: number;
  ambangDeviasiProgresPersen: number;
  bobotPerencanaan: number;
  bobotPemilihan: number;
  bobotPelaksanaan: number;
  bobotPenganggaran: number;
  ambangRisikoSedang: number;
  ambangRisikoTinggi: number;
  ambangRisikoSangatTinggi: number;
}

export interface RiskIndicatorHit {
  kode: string;
  pilar: RiskPillar;
  nama: string;
  bobot: number;
  skor: number;
  alasan: string;
  sumberData: string;
  rekomendasi: string;
}

export interface PackageRiskAssessment {
  idRup: string;
  tahunAnggaran: number;
  skor: number;
  kategori: RiskCategory;
  belumDapatDinilai: boolean;
  alasanBelumDinilai?: string;
  indikator: RiskIndicatorHit[];
  disclaimer: string;
}

export interface MethodComplianceResult {
  status: 'Sesuai Ketentuan Umum' | 'Perlu Verifikasi Pengecualian' | 'Indikasi Ketidaksesuaian' | 'Data Belum Lengkap';
  alasan: string;
  dasarPertimbangan: string;
}

export interface ScheduleAnomalyResult {
  jadwalTerlewati: boolean;
  jadwalBelumLengkap: boolean;
  konsentrasiAkhirTahun: boolean;
  pelaksanaanSingkat: boolean;
  urutanTidakKonsisten: boolean;
  durasiPelaksanaanHari: number | null;
  detail: string[];
}

export interface RupChangeRecord {
  id: string;
  snapshotId: string;
  tanggalTerdeteksi: string;
  tahunAnggaran: number;
  idRup: string;
  namaOpd: string;
  namaPaket: string;
  jenisPerubahan:
    | 'Penambahan Paket Baru'
    | 'Paket Tidak Ditemukan'
    | 'Perubahan Nama Paket'
    | 'Perubahan Pagu Anggaran'
    | 'Perubahan Metode Pengadaan'
    | 'Perubahan Jadwal'
    | 'Perubahan Sumber Dana';
  nilaiAwal: string;
  nilaiTerbaru: string;
  selisihNominal: number | null;
  persentasePerubahan: number | null;
  isSimulasi: boolean;
}

export interface SyncLogEntry {
  id: string;
  waktuSync: string;
  sumber: string;
  mode: 'OTOMATIS' | 'MANUAL' | 'IMPOR_FILE';
  status: 'BERHASIL' | 'TERBATAS_CLOUDFLARE' | 'GAGAL';
  jumlahDiproses: number;
  jumlahBaru: number;
  jumlahDiperbarui: number;
  jumlahDuplikatDilewati: number;
  pesan: string;
}

export interface OpdSummary {
  namaOpd: string;
  jumlahPaket: number;
  totalPagu: number;
  jumlahPenyedia: number;
  paguPenyedia: number;
  jumlahSwakelola: number;
  paguSwakelola: number;
  jumlahTender: number;
  jumlahPengadaanLangsung: number;
  jumlahEPurchasing: number;
  jumlahPaketBerisiko: number;
  skorRisikoRataRata: number;
  tingkatRisiko: RiskCategory;
}

export interface AppSettings {
  namaInstansi: string;
  namaPemda: string;
  alamatInstansi: string;
  namaInspektur: string;
  nipInspektur: string;
  logoPemdaUrl: string;
  logoInspektoratUrl: string;
  autoSyncIntervalMenit: number;
}

export interface UserAccount {
  id: string;
  email: string;
  nama: string;
  role: UserRole;
  namaOpd?: string;
  aktif: boolean;
  createdAt: string;
}
