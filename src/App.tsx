import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  BarChart3,
  Bot,
  Building2,
  CalendarClock,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Database,
  FileSpreadsheet,
  FolderKanban,
  GitCompare,
  History,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import {
  SIMULATION_AUDIT_FINDINGS,
  SIMULATION_EXECUTION_RECORDS,
  SIMULATION_OPD_NOTES,
  SIMULATION_POKIR_PROPOSALS,
  SIMULATION_RUP_CHANGES,
  SIMULATION_RUP_PACKAGES,
} from './shared/simulationData.ts';
import { assessPackageRisk, DEFAULT_RISK_CONFIG } from './shared/riskEngine.ts';
import type {
  AppSettings,
  AuditFinding,
  DataMode,
  ExecutionRecord,
  OpdNote,
  PackageRiskAssessment,
  PokirProposal,
  RiskConfig,
  RupChangeRecord,
  RupPackage,
  StatusTindakLanjut,
  SupportingDocMeta,
  SyncLogEntry,
  UserRole,
} from './shared/types.ts';
import { InspektoratLogoSlot, KarawangLogoSlot, OfflineIndicator, PWAInstallButton } from './components/BrandCrests.tsx';
import { AuthModal, type AuthSession } from './components/AuthModal.tsx';
import { PackageDetailDrawer } from './components/PackageDetailDrawer.tsx';
import { AiAssistantDrawer } from './components/AiAssistantDrawer.tsx';
import { DashboardView } from './views/DashboardView.tsx';
import { OpdMonitoringView } from './views/OpdMonitoringView.tsx';
import { RupDatabaseView } from './views/RupDatabaseView.tsx';
import { MethodMonitoringView } from './views/MethodMonitoringView.tsx';
import { ScheduleMonitoringView } from './views/ScheduleMonitoringView.tsx';
import { ExecutionMonitoringView } from './views/ExecutionMonitoringView.tsx';
import { RiskAndEwsView } from './views/RiskAndEwsView.tsx';
import { PokirMonitoringView } from './views/PokirMonitoringView.tsx';
import { RupChangesView } from './views/RupChangesView.tsx';
import { YearComparisonView } from './views/YearComparisonView.tsx';
import { FollowUpMonitoringView } from './views/FollowUpMonitoringView.tsx';
import { ReportsExportView } from './views/ReportsExportView.tsx';
import { DataManagementView } from './views/DataManagementView.tsx';
import { UserSettingsView } from './views/UserSettingsView.tsx';

type NavId =
  | 'dashboard'
  | 'opd'
  | 'rup'
  | 'metode'
  | 'jadwal'
  | 'pelaksanaan'
  | 'risiko'
  | 'ews'
  | 'pokir'
  | 'perubahan'
  | 'antar_tahun'
  | 'tindak_lanjut'
  | 'laporan'
  | 'manajemen_data'
  | 'pengaturan';

const MENU_ITEMS: { id: NavId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard Eksekutif', icon: LayoutDashboard },
  { id: 'opd', label: 'Monitoring Perangkat Daerah', icon: Building2 },
  { id: 'rup', label: 'Rencana Umum Pengadaan', icon: FolderKanban },
  { id: 'metode', label: 'Monitoring Metode Pengadaan', icon: SlidersHorizontal },
  { id: 'jadwal', label: 'Monitoring Jadwal Pengadaan', icon: CalendarClock },
  { id: 'pelaksanaan', label: 'Monitoring Pelaksanaan Pengadaan', icon: Activity },
  { id: 'risiko', label: 'Analisis Risiko Pengadaan', icon: ShieldAlert },
  { id: 'ews', label: 'Early Warning System', icon: AlertOctagon },
  { id: 'pokir', label: 'Monitoring Pokok-Pokok Pikiran DPRD', icon: Landmark },
  { id: 'perubahan', label: 'Analisis Perubahan RUP', icon: History },
  { id: 'antar_tahun', label: 'Perbandingan Antar Tahun', icon: GitCompare },
  { id: 'tindak_lanjut', label: 'Monitoring Tindak Lanjut', icon: CheckSquare },
  { id: 'laporan', label: 'Laporan dan Ekspor Data', icon: FileSpreadsheet },
  { id: 'manajemen_data', label: 'Manajemen Data', icon: Database },
  { id: 'pengaturan', label: 'Pengaturan Pengguna', icon: Settings },
];

const DEFAULT_SETTINGS: AppSettings = {
  namaInstansi: 'Inspektorat Daerah Kabupaten Karawang',
  namaPemda: 'Pemerintah Kabupaten Karawang',
  alamatInstansi: 'Jl. Jenderal Ahmad Yani No. 1, Karangpawitan, Karawang',
  namaInspektur: 'Pejabat Inspektur Daerah (Dapat Dikonfigurasi)',
  nipInspektur: 'NIP. -',
  logoPemdaUrl: '',
  logoInspektoratUrl: '',
  autoSyncIntervalMenit: 360,
};

export default function App() {
  const [activeNav, setActiveNav] = useState<NavId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  const [dataMode, setDataMode] = useState<DataMode>('SIMULASI');
  const [selectedYear, setSelectedYear] = useState<number>(2027);
  const [selectedOpd, setSelectedOpd] = useState<string | null>(null);
  const [selectedPackage, setSelectedPackage] = useState<RupPackage | null>(null);
  const [aiOpen, setAiOpen] = useState(false);

  // Auth & RBAC state (Bearer token stored strictly in React memory)
  const [session, setSession] = useState<AuthSession | null>(null);
  const [bootstrapAvailable, setBootstrapAvailable] = useState(false);
  const [envPasscodeConfigured, setEnvPasscodeConfigured] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Official DB state
  const [officialRup, setOfficialRup] = useState<RupPackage[]>([]);
  const [officialExec, setOfficialExec] = useState<ExecutionRecord[]>([]);
  const [officialPokir, setOfficialPokir] = useState<PokirProposal[]>([]);
  const [officialFindings, setOfficialFindings] = useState<AuditFinding[]>([]);
  const [officialChanges, setOfficialChanges] = useState<RupChangeRecord[]>([]);
  const [officialNotes, setOfficialNotes] = useState<OpdNote[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);
  const [riskConfig, setRiskConfig] = useState<RiskConfig>(DEFAULT_RISK_CONFIG);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  // Simulation mutable overlays (for interactive testing of notes/findings if desired)
  const [simNotes, setSimNotes] = useState<OpdNote[]>(SIMULATION_OPD_NOTES);
  const [simFindings, setSimFindings] = useState<AuditFinding[]>(SIMULATION_AUDIT_FINDINGS);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const loadAllBackendData = async (tokenOverride?: string | null) => {
    const activeToken = tokenOverride !== undefined ? tokenOverride : session?.token;
    const headers: Record<string, string> = activeToken ? { Authorization: `Bearer ${activeToken}` } : {};

    try {
      const [authSt, cfgRes, setRes, rupRes, execRes, pokirRes, chgRes, syncRes] = await Promise.all([
        fetch('/api/auth/status', { headers }),
        fetch('/api/risk-config'),
        fetch('/api/settings'),
        fetch('/api/rup/all'),
        fetch('/api/execution'),
        fetch('/api/pokir'),
        fetch('/api/changes'),
        fetch('/api/sync-logs'),
      ]);

      if (authSt.ok) {
        const a = (await authSt.json()) as {
          bootstrapAvailable: boolean;
          envPasscodeConfigured: boolean;
        };
        setBootstrapAvailable(a.bootstrapAvailable);
        setEnvPasscodeConfigured(a.envPasscodeConfigured);
      }
      if (cfgRes.ok) {
        const d = (await cfgRes.json()) as { config: RiskConfig };
        setRiskConfig(d.config);
      }
      if (setRes.ok) {
        const d = (await setRes.json()) as { settings: AppSettings };
        setAppSettings(d.settings);
      }
      if (rupRes.ok) {
        const d = (await rupRes.json()) as { items: RupPackage[] };
        setOfficialRup(d.items);
      }
      if (execRes.ok) {
        const d = (await execRes.json()) as { items: ExecutionRecord[] };
        setOfficialExec(d.items);
      }
      if (pokirRes.ok) {
        const d = (await pokirRes.json()) as { items: PokirProposal[] };
        setOfficialPokir(d.items);
      }
      if (chgRes.ok) {
        const d = (await chgRes.json()) as { items: RupChangeRecord[] };
        setOfficialChanges(d.items);
      }
      if (syncRes.ok) {
        const d = (await syncRes.json()) as { logs: SyncLogEntry[] };
        setSyncLogs(d.logs);
      }

      if (activeToken) {
        const [fndRes, noteRes] = await Promise.all([
          fetch('/api/findings', { headers }),
          fetch('/api/opd-notes', { headers }),
        ]);
        if (fndRes.ok) {
          const d = (await fndRes.json()) as { items: AuditFinding[] };
          setOfficialFindings(d.items);
        }
        if (noteRes.ok) {
          const d = (await noteRes.json()) as { items: OpdNote[] };
          setOfficialNotes(d.items);
        }
      }
    } catch {
      // Handled gracefully by offline/empty UI states
    }
  };

  useEffect(() => {
    loadAllBackendData();
  }, []);

  const userRole: UserRole = session?.user.role ?? 'PUBLIK';

  // Select dataset strictly based on dataMode (never mixing Simulation with Official!)
  const allPackagesAllYears = dataMode === 'RESMI' ? officialRup : SIMULATION_RUP_PACKAGES;
  const allExecutions = dataMode === 'RESMI' ? officialExec : SIMULATION_EXECUTION_RECORDS;
  const allPokir = dataMode === 'RESMI' ? officialPokir : SIMULATION_POKIR_PROPOSALS;
  const allChanges = dataMode === 'RESMI' ? officialChanges : SIMULATION_RUP_CHANGES;
  const allFindings = dataMode === 'RESMI' ? officialFindings : simFindings;
  const allNotes = dataMode === 'RESMI' ? officialNotes : simNotes;

  const availableYears = useMemo(() => {
    const set = new Set<number>([2027, 2026, 2025]);
    for (const p of allPackagesAllYears) set.add(p.tahunAnggaran);
    return Array.from(set).sort((a, b) => b - a);
  }, [allPackagesAllYears]);

  const packagesForYear = useMemo(() => {
    let list = allPackagesAllYears.filter((p) => p.tahunAnggaran === selectedYear);
    if (userRole === 'PERANGKAT_DAERAH' && session?.user.namaOpd) {
      list = list.filter((p) => p.namaOpd === session.user.namaOpd);
    }
    return list;
  }, [allPackagesAllYears, selectedYear, userRole, session]);

  const executionsForYear = useMemo(
    () => allExecutions.filter((e) => e.tahunAnggaran === selectedYear),
    [allExecutions, selectedYear]
  );

  const pokirForYear = useMemo(
    () => allPokir.filter((p) => p.tahunAnggaran === selectedYear),
    [allPokir, selectedYear]
  );

  const changesForYear = useMemo(
    () => allChanges.filter((c) => c.tahunAnggaran === selectedYear),
    [allChanges, selectedYear]
  );

  // Risk Engine Map across all years
  const riskMap = useMemo(() => {
    const execLookup = new Map(allExecutions.map((e) => [`${e.tahunAnggaran}::${e.idRup}`, e]));
    const byYear = new Map<number, RupPackage[]>();
    for (const p of allPackagesAllYears) {
      const arr = byYear.get(p.tahunAnggaran) ?? [];
      arr.push(p);
      byYear.set(p.tahunAnggaran, arr);
    }
    const map = new Map<string, PackageRiskAssessment>();
    for (const p of allPackagesAllYears) {
      const sameYear = byYear.get(p.tahunAnggaran) ?? [p];
      const exec = execLookup.get(`${p.tahunAnggaran}::${p.idRup}`) ?? null;
      map.set(`${p.tahunAnggaran}::${p.idRup}`, assessPackageRisk(p, sameYear, exec, null, riskConfig));
    }
    return map;
  }, [allPackagesAllYears, allExecutions, riskConfig]);

  const handleSaveRiskConfig = async (next: RiskConfig) => {
    if (session?.token) {
      const res = await fetch('/api/risk-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(next),
      });
      if (res.ok) setRiskConfig(next);
    } else {
      setRiskConfig(next);
    }
  };

  const handleSaveAppSettings = async (next: AppSettings) => {
    if (session?.token) {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(next),
      });
      if (res.ok) setAppSettings(next);
    }
  };

  const handleAddOpdNote = async (note: { namaOpd: string; kategori: OpdNote['kategori']; isiCatatan: string }) => {
    if (dataMode === 'SIMULASI') {
      setSimNotes((prev) => [
        {
          id: `note_sim_${Date.now()}`,
          namaOpd: note.namaOpd,
          tahunAnggaran: selectedYear,
          penulis: session?.user.nama || 'Auditor APIP',
          peranPenulis: userRole,
          kategori: note.kategori,
          isiCatatan: note.isiCatatan,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      return;
    }
    if (!session?.token) return;
    const res = await fetch('/api/opd-notes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({ ...note, tahunAnggaran: selectedYear }),
    });
    if (res.ok) await loadAllBackendData();
  };

  const handleSaveExecution = async (rec: ExecutionRecord) => {
    if (!session?.token) return;
    const res = await fetch('/api/execution', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify(rec),
    });
    if (res.ok) await loadAllBackendData();
  };

  const handleImportPokir = async (items: PokirProposal[]) => {
    if (!session?.token) return;
    const res = await fetch('/api/pokir', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({ items }),
    });
    if (res.ok) await loadAllBackendData();
  };

  const handleCreateFinding = async (finding: AuditFinding) => {
    if (dataMode === 'SIMULASI') {
      setSimFindings((prev) => [finding, ...prev]);
      return;
    }
    if (!session?.token) return;
    const res = await fetch('/api/findings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify(finding),
    });
    if (res.ok) await loadAllBackendData();
  };

  const handleUpdateFinding = async (
    id: string,
    payload: {
      statusTindakLanjut?: StatusTindakLanjut;
      catatanAuditor?: string;
      dokumenPendukung?: SupportingDocMeta[];
      catatanPerubahan?: string;
    }
  ) => {
    if (dataMode === 'SIMULASI') {
      setSimFindings((prev) =>
        prev.map((f) => (f.id === id ? { ...f, ...payload, updatedAt: new Date().toISOString() } : f))
      );
      return;
    }
    if (!session?.token) return;
    const res = await fetch(`/api/findings/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify(payload),
    });
    if (res.ok) await loadAllBackendData();
  };

  const currentMenu = MENU_ITEMS.find((m) => m.id === activeNav)!;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Collapsible Sidebar & Mobile Drawer */}
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside
          aria-label="Navigasi Utama SI-MONPBJ"
          className={`no-print hidden lg:flex lg:flex-col lg:shrink-0 border-r border-slate-800 bg-[#0F172A] text-slate-200 transition-all duration-200 ${
            sidebarCollapsed ? 'w-[74px]' : 'w-[272px]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-4">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <KarawangLogoSlot customUrl={appSettings.logoPemdaUrl} className="h-9 w-9 shrink-0" />
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-bold tracking-tight text-white">
                    SI-MONPBJ
                  </div>
                  <div className="truncate text-[11px] text-slate-400">
                    Inspektorat Kab. Karawang
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Perluas sidebar navigasi' : 'Perkecil sidebar navigasi'}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </div>

          <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
            {MENU_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={sidebarCollapsed ? item.label : undefined}
                  onClick={() => {
                    setActiveNav(item.id);
                    if (item.id !== 'opd') setSelectedOpd(null);
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>

          {!sidebarCollapsed && (
            <div className="border-t border-slate-800 p-4 text-[11px] text-slate-400">
              <div className="flex items-center gap-2">
                <InspektoratLogoSlot customUrl={appSettings.logoInspektoratUrl} className="h-7 w-7 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate font-medium text-slate-200">Inspektorat Daerah</div>
                  <div className="truncate text-[10px]">Transparan · Akuntabel · Berintegritas</div>
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Menu Navigasi Seluler">
            <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
            <div className="relative z-10 flex h-full w-72 flex-col bg-[#0F172A] text-slate-200">
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
                <div className="flex items-center gap-2.5">
                  <KarawangLogoSlot customUrl={appSettings.logoPemdaUrl} className="h-8 w-8" />
                  <div>
                    <div className="font-display text-sm font-bold text-white">SI-MONPBJ</div>
                    <div className="text-[11px] text-slate-400">Kabupaten Karawang</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup menu navigasi"
                  className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
                {MENU_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveNav(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-medium ${
                        active ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        )}

        {/* Main Content Viewport */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header */}
          <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Buka menu navigasi"
                  className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-200"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="min-w-0">
                  <h1 className="truncate font-display text-base font-bold text-slate-900 sm:text-lg dark:text-white">
                    {currentMenu.label}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>Inspektorat Daerah Kabupaten Karawang</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">SiRUP D98</span>
                  </div>
                </div>
              </div>

              {/* Right Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Year Filter */}
                <label htmlFor="global-year-select" className="sr-only">Pilih Tahun Anggaran</label>
                <select
                  id="global-year-select"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      TA {yr}
                    </option>
                  ))}
                </select>

                {/* Mode Switcher */}
                <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setDataMode('SIMULASI')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                      dataMode === 'SIMULASI'
                        ? 'bg-amber-500 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    DATA SIMULASI
                  </button>
                  <button
                    type="button"
                    onClick={() => setDataMode('RESMI')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                      dataMode === 'RESMI'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Data Resmi
                  </button>
                </div>

                {/* AI Analyst Button */}
                <button
                  type="button"
                  onClick={() => setAiOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                >
                  <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                  Asisten AI
                </button>

                <PWAInstallButton />

                {/* Theme Toggle */}
                <button
                  type="button"
                  onClick={() => setDarkMode((d) => !d)}
                  aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                  className="rounded-lg border border-slate-300 p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>

                {/* Auth Button */}
                {session ? (
                  <div className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800">
                    <UserCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="max-w-[110px] truncate font-medium">{session.user.nama}</span>
                    <button
                      type="button"
                      aria-label="Keluar akun"
                      onClick={() => {
                        setSession(null);
                        setOfficialFindings([]);
                        setOfficialNotes([]);
                      }}
                      className="ml-1 rounded p-0.5 text-slate-500 hover:text-red-600"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 whitespace-nowrap"
                  >
                    Masuk Akun
                  </button>
                )}
              </div>
            </div>
          </header>

          {/* Data Mode Disclosure Strip */}
          {dataMode === 'SIMULASI' ? (
            <div className="no-print border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 sm:px-6 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <strong>DATA SIMULASI</strong> — Anda sedang melihat data demonstrasi terpisah, bukan data resmi Pemerintah Kabupaten Karawang. Gunakan menu Manajemen Data untuk sinkronisasi atau impor data resmi SiRUP D98.
            </div>
          ) : (
            <div className="no-print border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900 sm:px-6 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
              <strong>DATA RESMI TERIMPOR</strong> — Menampilkan data dari basis data resmi SiRUP Kabupaten Karawang ({officialRup.length} total paket tersimpan).
            </div>
          )}

          {/* Active Page View */}
          <main className="flex-1 p-4 sm:p-6">
            {activeNav === 'dashboard' && (
              <DashboardView
                packages={packagesForYear}
                allPackagesAllYears={allPackagesAllYears}
                riskMap={riskMap}
                selectedYear={selectedYear}
                dataMode={dataMode}
                riskConfig={riskConfig}
                onSelectPackage={setSelectedPackage}
                onNavigateOpd={(opd) => {
                  setSelectedOpd(opd);
                  setActiveNav('opd');
                }}
              />
            )}

            {activeNav === 'opd' && (
              <OpdMonitoringView
                packages={packagesForYear}
                riskMap={riskMap}
                selectedYear={selectedYear}
                selectedOpd={selectedOpd}
                onSelectOpd={setSelectedOpd}
                onSelectPackage={setSelectedPackage}
                opdNotes={allNotes}
                onAddOpdNote={handleAddOpdNote}
                userRole={userRole}
              />
            )}

            {activeNav === 'rup' && (
              <RupDatabaseView
                packages={packagesForYear}
                riskMap={riskMap}
                selectedYear={selectedYear}
                onSelectPackage={setSelectedPackage}
              />
            )}

            {activeNav === 'metode' && (
              <MethodMonitoringView
                packages={packagesForYear}
                riskConfig={riskConfig}
                onSaveConfig={handleSaveRiskConfig}
                onSelectPackage={setSelectedPackage}
                userRole={userRole}
              />
            )}

            {activeNav === 'jadwal' && (
              <ScheduleMonitoringView
                packages={packagesForYear}
                executions={executionsForYear}
                selectedYear={selectedYear}
                riskConfig={riskConfig}
                onSelectPackage={setSelectedPackage}
              />
            )}

            {activeNav === 'pelaksanaan' && (
              <ExecutionMonitoringView
                packages={packagesForYear}
                executions={executionsForYear}
                dataMode={dataMode}
                selectedYear={selectedYear}
                userRole={userRole}
                userOpd={session?.user.namaOpd}
                onSaveExecution={handleSaveExecution}
                onSelectPackage={setSelectedPackage}
              />
            )}

            {(activeNav === 'risiko' || activeNav === 'ews') && (
              <RiskAndEwsView
                mode={activeNav === 'ews' ? 'ews' : 'risk'}
                packages={packagesForYear}
                riskMap={riskMap}
                riskConfig={riskConfig}
                userRole={userRole}
                onSaveConfig={handleSaveRiskConfig}
                onSelectPackage={setSelectedPackage}
              />
            )}

            {activeNav === 'pokir' && (
              <PokirMonitoringView
                pokirList={pokirForYear}
                packages={packagesForYear}
                dataMode={dataMode}
                selectedYear={selectedYear}
                userRole={userRole}
                onImportPokir={handleImportPokir}
                onSelectPackage={setSelectedPackage}
              />
            )}

            {activeNav === 'perubahan' && (
              <RupChangesView changes={changesForYear} selectedYear={selectedYear} />
            )}

            {activeNav === 'antar_tahun' && (
              <YearComparisonView allPackagesAllYears={allPackagesAllYears} riskMap={riskMap} />
            )}

            {activeNav === 'tindak_lanjut' && (
              <FollowUpMonitoringView
                findings={allFindings}
                packages={packagesForYear}
                dataMode={dataMode}
                selectedYear={selectedYear}
                userRole={userRole}
                userName={session?.user.nama || 'Pengguna'}
                userOpd={session?.user.namaOpd}
                onCreateFinding={handleCreateFinding}
                onUpdateFinding={handleUpdateFinding}
                onOpenLogin={() => setAuthModalOpen(true)}
              />
            )}

            {activeNav === 'laporan' && (
              <ReportsExportView
                packages={packagesForYear}
                riskMap={riskMap}
                changes={changesForYear}
                pokirList={pokirForYear}
                findings={allFindings}
                settings={appSettings}
                dataMode={dataMode}
                selectedYear={selectedYear}
                userRole={userRole}
              />
            )}

            {activeNav === 'manajemen_data' && (
              <DataManagementView
                syncLogs={syncLogs}
                officialCount={officialRup.length}
                selectedYear={selectedYear}
                dataMode={dataMode}
                onSwitchDataMode={setDataMode}
                userRole={userRole}
                authToken={session?.token ?? null}
                onSyncComplete={() => loadAllBackendData()}
                onOpenLogin={() => setAuthModalOpen(true)}
              />
            )}

            {activeNav === 'pengaturan' && (
              <UserSettingsView
                settings={appSettings}
                userRole={userRole}
                authToken={session?.token ?? null}
                opdNames={Array.from(new Set(allPackagesAllYears.map((p) => p.namaOpd))).sort()}
                onSaveSettings={handleSaveAppSettings}
                onOpenLogin={() => setAuthModalOpen(true)}
              />
            )}
          </main>

          <footer className="no-print border-t border-slate-200 bg-white px-6 py-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>SI-MONPBJ · Inspektorat Daerah Kabupaten Karawang</span>
              <span>Pengadaan Transparan, Akuntabel, dan Berintegritas.</span>
            </div>
          </footer>
        </div>
      </div>

      {/* Drawers & Modals */}
      <PackageDetailDrawer
        pkg={selectedPackage}
        risk={selectedPackage ? riskMap.get(`${selectedPackage.tahunAnggaran}::${selectedPackage.idRup}`) : undefined}
        execution={
          selectedPackage
            ? allExecutions.find(
                (e) => e.tahunAnggaran === selectedPackage.tahunAnggaran && e.idRup === selectedPackage.idRup
              ) ?? null
            : null
        }
        riskConfig={riskConfig}
        onClose={() => setSelectedPackage(null)}
        canCreateFinding={['SUPER_ADMIN', 'AUDITOR_APIP', 'INSPEKTUR'].includes(userRole)}
        onCreateFinding={() => {
          setSelectedPackage(null);
          setActiveNav('tindak_lanjut');
        }}
      />

      <AiAssistantDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        dataMode={dataMode}
        selectedYear={selectedYear}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        bootstrapAvailable={bootstrapAvailable}
        envPasscodeConfigured={envPasscodeConfigured}
        onAuthenticated={async (sess) => {
          setSession(sess);
          await loadAllBackendData(sess.token);
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
