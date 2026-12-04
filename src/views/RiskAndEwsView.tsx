import React, { useMemo, useState } from 'react';
import { Save, ShieldAlert } from 'lucide-react';
import { formatRupiah } from '../shared/formatters.ts';
import { RISK_DISCLAIMER } from '../shared/riskEngine.ts';
import { riskBadgeStyle } from '../components/PackageDetailDrawer.tsx';
import type {
  PackageRiskAssessment,
  RiskConfig,
  RiskPillar,
  RupPackage,
  UserRole,
} from '../shared/types.ts';

interface RiskAndEwsViewProps {
  mode: 'risk' | 'ews';
  packages: RupPackage[];
  riskMap: Map<string, PackageRiskAssessment>;
  riskConfig: RiskConfig;
  userRole: UserRole;
  onSaveConfig: (next: RiskConfig) => Promise<void>;
  onSelectPackage: (pkg: RupPackage) => void;
}

export const RiskAndEwsView: React.FC<RiskAndEwsViewProps> = ({
  mode,
  packages,
  riskMap,
  riskConfig,
  userRole,
  onSaveConfig,
  onSelectPackage,
}) => {
  const [pillarFilter, setPillarFilter] = useState<'ALL' | RiskPillar>('ALL');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [draft, setDraft] = useState<RiskConfig>(riskConfig);
  const [saving, setSaving] = useState(false);

  const canConfigure = ['SUPER_ADMIN', 'INSPEKTUR', 'AUDITOR_APIP'].includes(userRole);

  const items = useMemo(() => {
    return packages
      .map((pkg) => ({
        pkg,
        risk: riskMap.get(`${pkg.tahunAnggaran}::${pkg.idRup}`),
      }))
      .filter((x): x is { pkg: RupPackage; risk: PackageRiskAssessment } => Boolean(x.risk))
      .filter(({ risk }) => {
        if (catFilter !== 'ALL' && risk.kategori !== catFilter) return false;
        if (pillarFilter !== 'ALL' && !risk.indikator.some((i) => i.pilar === pillarFilter)) return false;
        return true;
      })
      .sort((a, b) => b.risk.skor - a.risk.skor);
  }, [packages, riskMap, catFilter, pillarFilter]);

  const counts = useMemo(() => {
    let sangatTinggi = 0;
    let tinggi = 0;
    let sedang = 0;
    let rendah = 0;
    let belumDinilai = 0;
    for (const pkg of packages) {
      const r = riskMap.get(`${pkg.tahunAnggaran}::${pkg.idRup}`);
      if (!r || r.belumDapatDinilai) belumDinilai++;
      else if (r.kategori === 'Risiko Sangat Tinggi') sangatTinggi++;
      else if (r.kategori === 'Risiko Tinggi') tinggi++;
      else if (r.kategori === 'Risiko Sedang') sedang++;
      else rendah++;
    }
    return { sangatTinggi, tinggi, sedang, rendah, belumDinilai };
  }, [packages, riskMap]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveConfig(draft);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Disclaimer APIP */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <span className="font-semibold">Prinsip Kehati-hatian Pengawasan APIP:</span> {RISK_DISCLAIMER} Paket yang belum memiliki kelengkapan data dipisahkan ke kategori <strong>Belum Dapat Dinilai</strong> (bukan Risiko Rendah).
        </div>
      </div>

      {/* Category summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: 'Risiko Sangat Tinggi', val: counts.sangatTinggi, cls: 'text-red-700 dark:text-red-400' },
          { label: 'Risiko Tinggi', val: counts.tinggi, cls: 'text-red-600 dark:text-red-400' },
          { label: 'Risiko Sedang', val: counts.sedang, cls: 'text-amber-600 dark:text-amber-400' },
          { label: 'Risiko Rendah', val: counts.rendah, cls: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Belum Dapat Dinilai', val: counts.belumDinilai, cls: 'text-slate-600 dark:text-slate-300' },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => setCatFilter(catFilter === card.label ? 'ALL' : card.label)}
            className={`rounded-xl border p-3.5 text-left transition-colors ${
              catFilter === card.label
                ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
            }`}
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{card.label}</div>
            <div className={`mt-1 text-xl font-bold tabular-nums ${card.cls}`}>{card.val}</div>
          </button>
        ))}
      </div>

      {/* Configurable EWS Parameters */}
      {mode === 'ews' && (
        <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Konfigurasi Parameter &amp; Bobot Early Warning System (EWS)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sesuaikan bobot pilar penilaian (0.5x – 2.0x) dan ambang skor kategori risiko (0–100).
              </p>
            </div>
            {canConfigure && (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Menyimpan...' : 'Terapkan Parameter EWS'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="ews-b-per" className="block text-xs font-medium text-slate-700 dark:text-slate-300">Bobot Perencanaan</label>
              <input
                id="ews-b-per"
                type="number"
                step="0.1"
                min="0.5"
                max="2"
                disabled={!canConfigure}
                value={draft.bobotPerencanaan}
                onChange={(e) => setDraft((c) => ({ ...c, bobotPerencanaan: Number(e.target.value) || 1 }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="ews-b-pem" className="block text-xs font-medium text-slate-700 dark:text-slate-300">Bobot Pemilihan Penyedia</label>
              <input
                id="ews-b-pem"
                type="number"
                step="0.1"
                min="0.5"
                max="2"
                disabled={!canConfigure}
                value={draft.bobotPemilihan}
                onChange={(e) => setDraft((c) => ({ ...c, bobotPemilihan: Number(e.target.value) || 1 }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="ews-b-pel" className="block text-xs font-medium text-slate-700 dark:text-slate-300">Bobot Pelaksanaan</label>
              <input
                id="ews-b-pel"
                type="number"
                step="0.1"
                min="0.5"
                max="2"
                disabled={!canConfigure}
                value={draft.bobotPelaksanaan}
                onChange={(e) => setDraft((c) => ({ ...c, bobotPelaksanaan: Number(e.target.value) || 1 }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="ews-near-pct" className="block text-xs font-medium text-slate-700 dark:text-slate-300">Mendekati Batas PL (%)</label>
              <input
                id="ews-near-pct"
                type="number"
                min="75"
                max="99"
                disabled={!canConfigure}
                value={draft.persenMendekatiBatas}
                onChange={(e) => setDraft((c) => ({ ...c, persenMendekatiBatas: Number(e.target.value) || 90 }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
        </form>
      )}

      {/* Filter by 4 Pillars */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'Risiko Perencanaan', 'Risiko Pemilihan Penyedia', 'Risiko Pelaksanaan', 'Risiko Penganggaran'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPillarFilter(p)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                pillarFilter === p
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {p === 'ALL' ? 'Semua Pilar Risiko' : p}
            </button>
          ))}
        </div>
        {catFilter !== 'ALL' && (
          <button
            type="button"
            onClick={() => setCatFilter('ALL')}
            className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            Reset Kategori
          </button>
        )}
      </div>

      {/* Risk List */}
      <div className="space-y-3">
        {items.map(({ pkg, risk }) => (
          <div
            key={pkg.id}
            className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
                  <span>ID RUP: {pkg.idRup}</span>
                  <span aria-hidden="true">·</span>
                  <span>{pkg.namaOpd}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatRupiah(pkg.paguAnggaran)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectPackage(pkg)}
                  className="mt-1 text-left text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  {pkg.namaPaket}
                </button>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                  {risk.belumDapatDinilai ? 'N/A' : `Skor ${risk.skor}/100`}
                </span>
                <span className={`rounded border px-2.5 py-0.5 text-xs font-medium ${riskBadgeStyle(risk.kategori)}`}>
                  {risk.kategori}
                </span>
              </div>
            </div>

            {risk.indikator.length > 0 ? (
              <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                {risk.indikator.map((ind) => (
                  <div key={ind.kode} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
                    <div className="flex items-center justify-between gap-2 font-medium text-slate-900 dark:text-white">
                      <span>{ind.pilar} · {ind.nama}</span>
                      <span className="font-mono tabular-nums text-slate-500">+{ind.skor}</span>
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">{ind.alasan}</p>
                    <p className="mt-1 text-[11px] text-blue-700 dark:text-blue-300">
                      Langkah APIP: {ind.rekomendasi}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Tidak ada indikator peringatan dini yang terpenuhi untuk paket ini.
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
