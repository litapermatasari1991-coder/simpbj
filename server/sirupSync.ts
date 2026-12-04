import {
  getOfficialRupPackages,
  insertRupChanges,
  insertSyncLog,
  saveRupSnapshot,
  upsertOfficialRupPackages,
} from './db.ts';
import { computeRupDiff, parseAndDeduplicateRupRows } from '../src/shared/riskEngine.ts';
import type { SyncLogEntry } from '../src/shared/types.ts';

const ALLOWED_SIRUP_HOSTS = new Set([
  'sirup.inaproc.id',
  'isb.lkpp.go.id',
  'inaproc.id',
  'data.go.id',
]);

export function validateSirupUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('URL sumber SiRUP wajib menggunakan protokol HTTPS.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!ALLOWED_SIRUP_HOSTS.has(hostname)) {
    throw new Error(
      `Host "${hostname}" tidak termasuk dalam daftar sumber resmi yang diizinkan (${Array.from(ALLOWED_SIRUP_HOSTS).join(', ')}).`
    );
  }
  return parsed;
}

export async function runSirupSync(
  tahunAnggaran: number,
  mode: 'MANUAL' | 'OTOMATIS',
  customIsbUrl?: string
): Promise<{
  log: SyncLogEntry;
  httpStatus: number | null;
  blockedByCloudflare: boolean;
}> {
  const targetUrl =
    customIsbUrl?.trim() ||
    process.env.SIRUP_ISB_API_URL?.trim() ||
    'https://sirup.inaproc.id/sirup/rekap/klpd/D98';

  const now = new Date().toISOString();
  const logId = `sync_${Date.now()}`;

  let validatedUrl: URL;
  try {
    validatedUrl = validateSirupUrl(targetUrl);
  } catch (err) {
    const log: SyncLogEntry = {
      id: logId,
      waktuSync: now,
      sumber: targetUrl,
      mode,
      status: 'GAGAL',
      jumlahDiproses: 0,
      jumlahBaru: 0,
      jumlahDiperbarui: 0,
      jumlahDuplikatDilewati: 0,
      pesan: err instanceof Error ? err.message : 'URL tidak valid.',
    };
    insertSyncLog(log);
    return { log, httpStatus: null, blockedByCloudflare: false };
  }

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json, text/html;q=0.9',
      'User-Agent': 'SI-MONPBJ-Inspektorat-Karawang/1.0',
    };
    const isbKey = process.env.SIRUP_ISB_API_KEY?.trim();
    if (isbKey && validatedUrl.hostname === 'isb.lkpp.go.id') {
      headers.Authorization = `Bearer ${isbKey}`;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    const response = await fetch(validatedUrl.toString(), {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const cfMitigated = response.headers.get('cf-mitigated') || '';
    const contentType = response.headers.get('content-type') || '';

    if (response.status === 403 || cfMitigated.toLowerCase().includes('challenge')) {
      const log: SyncLogEntry = {
        id: logId,
        waktuSync: now,
        sumber: validatedUrl.toString(),
        mode,
        status: 'TERBATAS_CLOUDFLARE',
        jumlahDiproses: 0,
        jumlahBaru: 0,
        jumlahDiperbarui: 0,
        jumlahDuplikatDilewati: 0,
        pesan:
          'Akses langsung ke sirup.inaproc.id/sirup/rekap/klpd/D98 ditolak oleh proteksi Cloudflare (HTTP 403 Challenge) & X-Frame-Options: SAMEORIGIN. Gunakan API resmi ISB LKPP (isb.lkpp.go.id) atau unggah file ekspor SiRUP (Excel/CSV/JSON) melalui menu Manajemen Data.',
      };
      insertSyncLog(log);
      return { log, httpStatus: response.status, blockedByCloudflare: true };
    }

    if (!response.ok) {
      const log: SyncLogEntry = {
        id: logId,
        waktuSync: now,
        sumber: validatedUrl.toString(),
        mode,
        status: 'GAGAL',
        jumlahDiproses: 0,
        jumlahBaru: 0,
        jumlahDiperbarui: 0,
        jumlahDuplikatDilewati: 0,
        pesan: `Server SiRUP/ISB mengembalikan status HTTP ${response.status}.`,
      };
      insertSyncLog(log);
      return { log, httpStatus: response.status, blockedByCloudflare: false };
    }

    if (!contentType.includes('application/json')) {
      const log: SyncLogEntry = {
        id: logId,
        waktuSync: now,
        sumber: validatedUrl.toString(),
        mode,
        status: 'GAGAL',
        jumlahDiproses: 0,
        jumlahBaru: 0,
        jumlahDiperbarui: 0,
        jumlahDuplikatDilewati: 0,
        pesan: `Endpoint merespons HTML (${contentType}) tanpa payload JSON terstruktur. Silakan gunakan URL API JSON ISB LKPP resmi atau impor file Excel/CSV/JSON.`,
      };
      insertSyncLog(log);
      return { log, httpStatus: response.status, blockedByCloudflare: false };
    }

    const rawJson = (await response.json()) as unknown;
    const rows: Record<string, unknown>[] = Array.isArray(rawJson)
      ? rawJson
      : typeof rawJson === 'object' && rawJson !== null && Array.isArray((rawJson as { data?: unknown[] }).data)
        ? ((rawJson as { data: Record<string, unknown>[] }).data)
        : [];

    if (rows.length === 0) {
      const log: SyncLogEntry = {
        id: logId,
        waktuSync: now,
        sumber: validatedUrl.toString(),
        mode,
        status: 'BERHASIL',
        jumlahDiproses: 0,
        jumlahBaru: 0,
        jumlahDiperbarui: 0,
        jumlahDuplikatDilewati: 0,
        pesan: 'Koneksi berhasil namun tidak ada baris paket RUP baru pada respons JSON.',
      };
      insertSyncLog(log);
      return { log, httpStatus: response.status, blockedByCloudflare: false };
    }

    const { packages, duplicatesSkipped } = parseAndDeduplicateRupRows(
      rows,
      tahunAnggaran,
      `API SiRUP/ISB (${validatedUrl.hostname})`
    );
    const oldList = getOfficialRupPackages(tahunAnggaran);
    const snapshotId = saveRupSnapshot(tahunAnggaran, validatedUrl.toString(), packages);
    const changes = computeRupDiff(oldList, packages, snapshotId, now, false);
    insertRupChanges(changes);
    const { inserted, updated } = upsertOfficialRupPackages(packages);

    const log: SyncLogEntry = {
      id: logId,
      waktuSync: now,
      sumber: validatedUrl.toString(),
      mode,
      status: 'BERHASIL',
      jumlahDiproses: packages.length,
      jumlahBaru: inserted,
      jumlahDiperbarui: updated,
      jumlahDuplikatDilewati: duplicatesSkipped,
      pesan: `Sinkronisasi berhasil: ${packages.length} paket diproses, ${changes.length} perubahan terdeteksi.`,
    };
    insertSyncLog(log);
    return { log, httpStatus: response.status, blockedByCloudflare: false };
  } catch (err) {
    const log: SyncLogEntry = {
      id: logId,
      waktuSync: now,
      sumber: validatedUrl.toString(),
      mode,
      status: 'GAGAL',
      jumlahDiproses: 0,
      jumlahBaru: 0,
      jumlahDiperbarui: 0,
      jumlahDuplikatDilewati: 0,
      pesan: err instanceof Error ? `Koneksi gagal: ${err.message}` : 'Gagal menghubungi sumber SiRUP.',
    };
    insertSyncLog(log);
    return { log, httpStatus: null, blockedByCloudflare: false };
  }
}
