# SI-MONPBJ — Sistem Informasi Monitoring Pengadaan Barang dan Jasa

**Instansi:** Inspektorat Daerah Kabupaten Karawang  
**Tagline:** *Pengadaan Transparan, Akuntabel, dan Berintegritas.*

SI-MONPBJ adalah platform eksekutif berbasis web dan Progressive Web App (PWA) untuk monitoring, evaluasi, pengendalian, dan pengawasan pengadaan barang dan jasa pada seluruh Perangkat Daerah di lingkungan Pemerintah Kabupaten Karawang.

---

## 1. Sumber Data & Integrasi SiRUP LKPP (`D98`)

Aplikasi dirancang untuk mengonsumsi data **Sistem Informasi Rencana Umum Pengadaan (SiRUP) LKPP Kabupaten Karawang** (`https://sirup.inaproc.id/sirup/rekap/klpd/D98`).

### Hasil Analisis Aksesibilitas Sumber Data
1. **Proteksi Cloudflare & Header Frame (`sirup.inaproc.id`)**: Permintaan langsung dari server maupun iframe browser ke `https://sirup.inaproc.id/sirup/rekap/klpd/D98` mengembalikan **`HTTP 403`** dengan tantangan Cloudflare (`cf-mitigated: challenge`) dan `x-frame-options: SAMEORIGIN`. Oleh karena itu, pengambilan langsung secara otomatis tanpa kredensial/whitelist akan ditolak oleh firewall LKPP.
2. **Domain Lama (`sirup.lkpp.go.id`)**: Host lama tidak dapat diresolusi DNS lagi.
3. **Kesiapan API Resmi (ISB LKPP)**: Portal `https://isb.lkpp.go.id` aktif (`HTTP 200`). Apabila Inspektorat Daerah Kabupaten Karawang memiliki endpoint dan token API ISB resmi LKPP, konfigurasikan pada variabel lingkungan `SIRUP_ISB_API_URL` dan `SIRUP_ISB_API_KEY` (atau masukkan URL ISB terpercaya saat sinkronisasi manual).
4. **Jalur Alternatif Impor Sah (Excel / CSV / JSON)**: Untuk operasional segera apabila endpoint API ISB belum tersedia, unduh rekap RUP Penyedia/Swakelola dari portal SiRUP Inaproc menggunakan browser resmi admin lalu unggah melalui menu **Manajemen Data → Impor Excel / CSV / JSON**.

### Integritas Data Resmi vs Simulasi
- Sistem **tidak pernah** menampilkan data simulasi sebagai data resmi Pemerintah Kabupaten Karawang.
- Pada mode awal tanpa data resmi yang diimpor, seluruh antarmuka menampilkan label tegas **`DATA SIMULASI`** dan tidak mencampurkannya dengan tabel basis data resmi.
- Setiap impor atau sinkronisasi memvalidasi dan melewati duplikat berdasarkan kunci komposit `(idRup, tahunAnggaran)`, menyimpan *snapshot* historis, dan mencatat rincian perubahan antar-snapshot.

---

## 2. Struktur Basis Data (`data/simpbj.db`)

Backend menggunakan `node:sqlite` (`DatabaseSync` bawaan Node.js v22+) yang menyimpan data secara persisten ke berkas `data/simpbj.db`:

| Tabel | Fungsi Utama |
| :--- | :--- |
| `users` | Akun pengguna dengan hashing kata sandi `scryptSync` + salt acak & peran RBAC (`SUPER_ADMIN`, `INSPEKTUR`, `AUDITOR_APIP`, `PERANGKAT_DAERAH`, `PUBLIK`). |
| `app_settings` | Konfigurasi instansi, nama kepala dinas/inspektur, NIP, alamat kop laporan, dan pengaturan tampilan. |
| `risk_config` | Parameter batas metode pengadaan (Pengadaan Langsung Barang/Konstruksi/Konsultansi) serta bobot 4 pilar skor risiko EWS. |
| `rup_packages` | Data RUP resmi Pemkab Karawang yang unik per `(tahun_anggaran, id_rup)`. |
| `rup_snapshots` | Rekam jejak *snapshot* JSON setiap sinkronisasi atau impor untuk analisis historis. |
| `rup_changes` | Daftar perubahan paket RUP (baru, dihapus, ubah pagu, metode, jadwal, sumber dana) hasil komparasi *snapshot*. |
| `sync_logs` | Log keberhasilan/kegagalan sinkronisasi SiRUP (`TERBATAS_CLOUDFLARE`, `BERHASIL`, `GAGAL`) dan impor berkas. |
| `execution_records` | Catatan realisasi pemilihan/kontrak/serapan fisik & keuangan (`Data Belum Tersedia` ditampilkan jika belum diisi). |
| `pokir_proposals` | Data usulan Pokok-Pokok Pikiran (Pokir) DPRD beserta tautan `id_rup_terkait`. |
| `audit_findings` | Kertas kerja temuan & monitoring tindak lanjut (terproteksi non-publik, tidak di-cache offline PWA). |
| `opd_notes` | Catatan pembinaan APIP dan klarifikasi Perangkat Daerah (terproteksi non-publik). |
| `audit_trail` | Rekam aktivitas pengguna penting (login, impor, perubahan temuan, ekspor cadangan). |

---

## 3. Variabel Lingkungan (`.env`)

Salin `.env.example` menjadi `.env` atau atur melalui panel Secrets / environment server:

- `GEMINI_API_KEY`: Kunci API Google Gemini untuk fitur **Asisten Analisis AI** (hanya dipanggil dari backend `/api/ai/analyze`, tidak pernah dikirim ke browser).
- `APP_URL`: URL publik aplikasi saat deploy.
- `SESSION_SECRET`: *(Opsional)* Rahasia penandatangan token HMAC-SHA256 sesi; jika kosong, server menghasilkan kunci acak aman saat startup.
- `ADMIN_PASSCODE`: *(Opsional)* Passcode cadangan untuk login Super Admin secara langsung melalui dialog masuk akun.
- `SIRUP_ISB_API_URL` & `SIRUP_ISB_API_KEY`: *(Opsional)* Endpoint JSON resmi ISB LKPP Kabupaten Karawang (D98) beserta kunci akses apabila telah diperoleh dari LKPP/UKPBJ.

---

## 4. Peran Pengguna (RBAC) & Aktivasi Awal

1. **Aktivasi Super Admin Pertama**: Saat belum ada pengguna di basis data, buka **Masuk Akun → Aktivasi Super Admin** (atau di menu *Pengaturan Pengguna*) untuk mendaftarkan akun `SUPER_ADMIN` pertama. Setelah Super Admin pertama aktif, pendaftaran mandiri ditutup dan pengelolaan akun dilakukan oleh Super Admin.
2. **Tingkat Peran**:
   - `SUPER_ADMIN`: Akses penuh manajemen pengguna, impor/sync, konfigurasi parameter, backup database, kop instansi, dan seluruh modul pengawasan.
   - `INSPEKTUR`: Dashboard eksekutif, validasi temuan `Selesai diverifikasi`, audit trail, konfigurasi parameter EWS, catatan APIP, dan ekspor laporan pimpinan.
   - `AUDITOR_APIP`: Sinkronisasi/impor data RUP & Pokir, pencatatan temuan, verifikasi tindak lanjut, catatan APIP, dan pembaruan realisasi.
   - `PERANGKAT_DAERAH`: Pembaruan progres realisasi OPD sendiri, unggah tindak lanjut temuan OPD sendiri, dan pengiriman klarifikasi OPD.
   - `PUBLIK`: Akses informasi transparansi agregat & daftar RUP publik saja (**diblokir** dari `audit_findings`, `opd_notes`, `audit_trail`, dan `backup`).

---

## 5. Instalasi, Build, dan Deployment

### Kebutuhan Sistem
- **Node.js v22.14+** (menggunakan `node:sqlite` dan dukungan TypeScript bawaan).

### Pengembangan Lokal
```bash
npm install
npm run dev
```
Server berjalan pada `http://localhost:3000` (Express API + Vite middleware).

### Pengujian Logika (Unit Test)
```bash
npx --yes tsx --test src/shared/riskEngine.test.ts
```

### Build & Jalankan Produksi
```bash
npm install
npm run lint
npm run build
NODE_ENV=production npm start
```
Perintah `npm start` menjalankan `node server.ts` yang melayani berkas statis `dist/` serta seluruh endpoint `/api/*` di port `3000`.

---

## 6. Panduan Pengujian Fitur Utama

1. **Dashboard Eksekutif & Drilldown**: Pastikan tahun default `2027` menampilkan 11 KPI, 8 grafik interaktif, dan spanduk `DATA SIMULASI`. Klik batang OPD, segmen metode/jenis, atau sel heatmap untuk membuka panel rincian paket.
2. **Pengawasan Perangkat Daerah & RUP**: Uji pencarian, filter pagu minimum/maksimum, pengurutan, ekspor Excel, serta buka profil Perangkat Daerah dan laci detail paket RUP.
3. **Kepatuhan Metode, Jadwal & Pelaksanaan**: Periksa pengecualian metode pada nilai > Rp200 jt (e-Purchasing/Penunjukan Langsung/Swakelola tidak otomatis ditandai tidak sesuai), kalender/timeline jadwal, dan status `"Data Belum Tersedia"` untuk paket tanpa catatan realisasi.
4. **Analisis Risiko & EWS**: Verifikasi pemisahan tegas antara `"Belum Dapat Dinilai"` (data jadwal/metode/pagu tidak lengkap) dan `"Risiko Rendah"`, serta disclaimer bahwa skor merupakan indikator awal untuk verifikasi APIP.
5. **Pokir DPRD, Perubahan RUP & Perbandingan Tahun**: Uji filter temuan Pokir, komparasi snapshot perubahan RUP, serta perbandingan lintas tahun (2025–2027) beserta catatan kelengkapan data.
6. **Manajemen Data & RBAC**: Aktifkan Super Admin pertama, uji **Sinkronisasi Manual SiRUP** untuk memastikan laporan status jujur (`TERBATAS_CLOUDFLARE` jika diblokir Cloudflare), unggah contoh CSV/Excel pada *Impor File*, lalu uji alur status 5 tahap di **Monitoring Tindak Lanjut**.
7. **Ekspor Laporan & Mode Offline PWA**: Uji pembuatan PDF ber-Kop Instansi, Excel multi-sheet, CSV, mode terang/gelap, serta bilah menu seluler.
