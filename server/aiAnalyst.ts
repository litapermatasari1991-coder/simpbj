import { GoogleGenAI } from '@google/genai';
import { getOfficialRupPackages, getRiskConfig, listOfficialExecutionRecords, listOfficialFindings } from './db.ts';
import { assessPackageRisk, summarizeByOpd } from '../src/shared/riskEngine.ts';
import { SIMULATION_EXECUTION_RECORDS, SIMULATION_RUP_PACKAGES } from '../src/shared/simulationData.ts';
import type { DataMode, PackageRiskAssessment, RupPackage } from '../src/shared/types.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY belum dikonfigurasi pada Secrets server. Silakan atur kunci API pada panel Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function buildVerifiedContextSummary(mode: DataMode, tahunAnggaran?: number) {
  const config = getRiskConfig();
  const allPackages = mode === 'RESMI' ? getOfficialRupPackages() : SIMULATION_RUP_PACKAGES;
  const packages = tahunAnggaran
    ? allPackages.filter((p) => p.tahunAnggaran === tahunAnggaran)
    : allPackages;

  const executions =
    mode === 'RESMI' ? listOfficialExecutionRecords(tahunAnggaran) : SIMULATION_EXECUTION_RECORDS;
  const execMap = new Map(executions.map((e) => [`${e.tahunAnggaran}::${e.idRup}`, e]));

  const byYearMap = new Map<number, RupPackage[]>();
  for (const p of allPackages) {
    const arr = byYearMap.get(p.tahunAnggaran) ?? [];
    arr.push(p);
    byYearMap.set(p.tahunAnggaran, arr);
  }

  const riskMap = new Map<string, PackageRiskAssessment>();
  for (const p of packages) {
    const sameYear = byYearMap.get(p.tahunAnggaran) ?? [p];
    const exec = execMap.get(`${p.tahunAnggaran}::${p.idRup}`) ?? null;
    riskMap.set(`${p.tahunAnggaran}::${p.idRup}`, assessPackageRisk(p, sameYear, exec, null, config));
  }

  const opdSummaries = summarizeByOpd(packages, riskMap);

  const methodStats = new Map<string, { count: number; pagu: number }>();
  for (const p of packages) {
    const cur = methodStats.get(p.metodePengadaan) ?? { count: 0, pagu: 0 };
    cur.count += 1;
    cur.pagu += p.paguAnggaran;
    methodStats.set(p.metodePengadaan, cur);
  }

  const yearComparison = Array.from(byYearMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([yr, list]) => ({
      tahun: yr,
      jumlahPaket: list.length,
      totalPagu: list.reduce((s, p) => s + p.paguAnggaran, 0),
    }));

  const highRiskPackages = packages
    .map((p) => ({ pkg: p, risk: riskMap.get(`${p.tahunAnggaran}::${p.idRup}`)! }))
    .filter((item) => item.risk && (item.risk.skor >= config.ambangRisikoSedang || item.risk.belumDapatDinilai))
    .sort((a, b) => b.risk.skor - a.risk.skor)
    .slice(0, 15)
    .map(({ pkg, risk }) => ({
      idRup: pkg.idRup,
      tahun: pkg.tahunAnggaran,
      opd: pkg.namaOpd,
      namaPaket: pkg.namaPaket,
      pagu: pkg.paguAnggaran,
      metode: pkg.metodePengadaan,
      skorRisiko: risk.skor,
      kategoriRisiko: risk.kategori,
      indikatorTerpenuhi: risk.indikator.map((i) => `${i.kode}: ${i.nama} (${i.alasan})`),
    }));

  const findingsCount = mode === 'RESMI' ? listOfficialFindings().length : 2;

  return {
    sumberData:
      mode === 'RESMI'
        ? 'Basis Data Resmi Terimpor/SiRUP KLPD D98 (Kabupaten Karawang)'
        : 'DATA SIMULASI (Data Demonstrasi SI-MONPBJ — Bukan Data Resmi Pemkab Karawang)',
    periodeTahunDipilih: tahunAnggaran ?? 'Semua Tahun Tersedia',
    cakupanTahunTersedia: yearComparison,
    ringkasan: {
      totalPaket: packages.length,
      totalPagu: packages.reduce((s, p) => s + p.paguAnggaran, 0),
      jumlahOpd: opdSummaries.length,
      jumlahPaketPenyedia: packages.filter((p) => p.kategoriPengadaan === 'Penyedia').length,
      jumlahPaketSwakelola: packages.filter((p) => p.kategoriPengadaan === 'Swakelola').length,
      jumlahDataPelaksanaanTersedia: executions.length,
      jumlahTemuanTindakLanjut: findingsCount,
    },
    komposisiMetode: Object.fromEntries(methodStats.entries()),
    topPerangkatDaerah: opdSummaries.slice(0, 10),
    daftarIndikasiRisikoTertinggi: highRiskPackages,
    keterbatasanAnalisis: [
      mode === 'SIMULASI'
        ? 'Mode aktif adalah DATA SIMULASI demonstrasi, bukan data resmi Pemerintah Kabupaten Karawang.'
        : 'Data bersumber dari impor/sinkronisasi yang tersimpan di sistem per tanggal penarikan terakhir.',
      executions.length === 0
        ? 'Data realisasi pelaksanaan kontrak (SPSE/E-Katalog) belum tersedia sehingga tidak dapat menyimpulkan status kontrak atau keterlambatan fisik.'
        : `Data pelaksanaan tersedia untuk ${executions.length} paket; paket lainnya berstatus Data Belum Tersedia.`,
      'Seluruh skor risiko merupakan indikasi awal untuk verifikasi APIP, bukan kesimpulan pelanggaran atau tindak pidana korupsi.',
    ],
  };
}

export async function runAiProcurementAnalysis(
  question: string,
  mode: DataMode,
  tahunAnggaran?: number
): Promise<{
  answer: string;
  model: string;
  sumberData: string;
  generatedAt: string;
}> {
  const ai = getAiClient();
  const verifiedData = buildVerifiedContextSummary(mode, tahunAnggaran);

  const systemInstruction = `Anda adalah Asisten Analisis Pengadaan Barang dan Jasa untuk Inspektorat Daerah Kabupaten Karawang pada aplikasi SI-MONPBJ.
ATURAN WAJIB:
1. Jawablah dalam Bahasa Indonesia yang formal, objektif, terstruktur, dan mudah dipahami pejabat pengawas (APIP/Inspektur).
2. HANYA gunakan angka, nama perangkat daerah, ID RUP, dan paket yang tercantum dalam DATA TERVERIFIKASI berikut. DILARANG KERAS mengarang angka, membuat temuan fiktif, atau mengarang pasal/dasar hukum.
3. Jika pengguna menanyakan data yang tidak ada dalam basis data (misalnya realisasi kontrak yang belum diimpor), nyatakan secara eksplisit bahwa data belum tersedia.
4. Setiap jawaban WAJIB mencantumkan bagian singkat di akhir: "Sumber Data & Keterbatasan Analisis" yang menyebutkan apakah data berasal dari DATA SIMULASI atau Data Resmi Terimpor, tahun anggaran yang dicakup, serta bahwa hasil deteksi merupakan indikasi awal yang memerlukan verifikasi APIP.
5. Format mata uang dalam Rupiah (Rp).`;

  const prompt = `Pertanyaan Pengguna:
${question}

DATA TERVERIFIKASI DARI DATABASE SISTEM (Hasil Perhitungan Deterministik):
${JSON.stringify(verifiedData, null, 2)}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Model AI tidak mengembalikan teks analisis.');
  }

  return {
    answer: text,
    model: 'gemini-4-hydrogen',
    sumberData: verifiedData.sumberData,
    generatedAt: new Date().toISOString(),
  };
}
