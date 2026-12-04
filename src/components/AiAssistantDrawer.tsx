import React, { useEffect, useState } from 'react';
import { Bot, Send, X } from 'lucide-react';
import type { DataMode } from '../shared/types.ts';

interface AiAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  dataMode: DataMode;
  selectedYear: number;
}

const PRESET_QUESTIONS = [
  'Perangkat daerah mana yang memiliki pagu pengadaan terbesar?',
  'Berapa jumlah paket pengadaan langsung tahun 2027?',
  'Tampilkan paket yang terindikasi pemecahan paket dan nilai risikonya.',
  'Buatkan ringkasan hasil monitoring pengadaan dan rekomendasi pengawasan APIP.',
  'Bandingkan pengadaan tahun 2026 dan 2027.',
];

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  meta?: string;
}

export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  open,
  onClose,
  dataMode,
  selectedYear,
}) => {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const askAi = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setError('');
    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', text: trimmed }]);
    setQuestion('');
    setLoading(true);
    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          mode: dataMode,
          tahunAnggaran: selectedYear,
        }),
      });
      const data = (await res.json()) as {
        answer?: string;
        model?: string;
        sumberData?: string;
        error?: string;
      };
      if (!res.ok || !data.answer) {
        setError(data.error || 'Gagal mendapatkan analisis AI.');
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: data.answer!,
          meta: `${data.sumberData} · Tahun ${selectedYear}`,
        },
      ]);
    } catch {
      setError('Gagal menghubungi layanan Asisten Analisis AI.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-drawer-title"
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Bot className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="ai-drawer-title" className="text-sm font-semibold text-slate-900 dark:text-white">
                Asisten Analisis Pengadaan
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Basis data: {dataMode === 'RESMI' ? 'Data Resmi SiRUP' : 'DATA SIMULASI'} · TA {selectedYear}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup asisten analisis"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 && (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Ajukan pertanyaan analisis pengadaan dalam Bahasa Indonesia. Seluruh perhitungan angka diambil dari hasil query/agregasi database terverifikasi beserta keterangan sumber dan keterbatasan analisis.
              </p>
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Contoh Pertanyaan Cepat:</div>
                {PRESET_QUESTIONS.map((pq) => (
                  <button
                    key={pq}
                    type="button"
                    onClick={() => askAi(pq)}
                    className="block w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs text-slate-700 hover:border-blue-400 hover:bg-blue-50/60 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-blue-700"
                  >
                    {pq}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl p-3.5 text-xs leading-relaxed ${
                m.role === 'user'
                  ? 'ml-8 bg-blue-600 text-white'
                  : 'mr-4 border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200'
              }`}
            >
              <div className="whitespace-pre-wrap">{m.text}</div>
              {m.meta && (
                <div className="mt-2 border-t border-slate-200 pt-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  {m.meta}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="mr-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              Menghitung agregasi basis data dan menyusun analisis...
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
              {error}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askAi(question);
          }}
          className="border-t border-slate-200 p-4 dark:border-slate-800"
        >
          <div className="flex gap-2">
            <label htmlFor="ai-question-input" className="sr-only">
              Pertanyaan analisis pengadaan
            </label>
            <input
              id="ai-question-input"
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Tulis pertanyaan pengawasan pengadaan..."
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={loading || !question.trim()}
              aria-label="Kirim pertanyaan ke asisten analisis"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Analisis
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
