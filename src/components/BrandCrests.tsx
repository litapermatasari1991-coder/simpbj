import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { isValidSafeUrl } from '../shared/formatters.ts';

export const KarawangLogoSlot: React.FC<{ customUrl?: string; className?: string }> = ({
  customUrl,
  className = 'h-9 w-9',
}) => {
  if (customUrl && (isValidSafeUrl(customUrl) || customUrl.startsWith('data:image/'))) {
    return (
      <img
        src={customUrl}
        alt="Logo Pemerintah Kabupaten Karawang"
        referrerPolicy="no-referrer"
        className={`${className} rounded-md object-contain bg-white/95 p-0.5`}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 40 40"
      className={className}
      aria-label="Emblem Pemerintah Kabupaten Karawang"
      role="img"
    >
      <rect width="40" height="40" rx="8" fill="#1E293B" stroke="#2563EB" strokeWidth="1.5" />
      <path d="M20 6L32 11V20C32 27.5 26.8 32.8 20 35C13.2 32.8 8 27.5 8 20V11L20 6Z" fill="#0F172A" stroke="#60A5FA" strokeWidth="1.4" />
      <path d="M14 25C16.5 21 18.5 18 20 13C21.5 18 23.5 21 26 25" fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="20" cy="26" r="2" fill="#FBBF24" />
    </svg>
  );
};

export const InspektoratLogoSlot: React.FC<{ customUrl?: string; className?: string }> = ({
  customUrl,
  className = 'h-9 w-9',
}) => {
  if (customUrl && (isValidSafeUrl(customUrl) || customUrl.startsWith('data:image/'))) {
    return (
      <img
        src={customUrl}
        alt="Logo Inspektorat Daerah Kabupaten Karawang"
        referrerPolicy="no-referrer"
        className={`${className} rounded-md object-contain bg-white/95 p-0.5`}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 40 40"
      className={className}
      aria-label="Emblem Inspektorat Daerah Kabupaten Karawang"
      role="img"
    >
      <rect width="40" height="40" rx="8" fill="#0F172A" stroke="#10B981" strokeWidth="1.5" />
      <path d="M20 7L31 12V20C31 27 26.2 32 20 34C13.8 32 9 27 9 20V12L20 7Z" fill="#1E293B" stroke="#10B981" strokeWidth="1.4" />
      <path d="M15 20.5L18.5 24L26 16" fill="none" stroke="#34D399" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Pasang Aplikasi
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Pasang iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-labelledby="ios-pwa-title">
            <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h3 id="ios-pwa-title" className="text-base font-semibold text-slate-900 dark:text-white">
                  Pasang SI-MONPBJ di iPhone/iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Tutup panduan pasang iOS"
                  className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 list-decimal space-y-2 pl-4 text-sm text-slate-600 dark:text-slate-300">
                <li>Ketuk tombol <strong>Bagikan (Share)</strong> pada bilah Safari.</li>
                <li>Gulir ke bawah dan pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-blue-600 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 shadow-sm dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
    >
      <WifiOff className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      <span>Mode Luring — Menampilkan aset publik tersimpan; dokumen audit rahasia tidak disimpan luring.</span>
    </div>
  );
};
