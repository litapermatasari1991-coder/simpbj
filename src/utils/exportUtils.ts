import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { csvEscape, formatDateTime } from '../shared/formatters.ts';
import type { AppSettings, DataMode } from '../shared/types.ts';

export function exportToExcel(filename: string, sheetName: string, rows: Record<string, unknown>[]) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportToCsv(filename: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.map(csvEscape).join(','),
    ...rows.map((row) => headers.map((h) => csvEscape(row[h])).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportToPdfReport(options: {
  filename: string;
  title: string;
  subtitle: string;
  settings: AppSettings;
  dataMode: DataMode;
  columns: string[];
  rows: (string | number)[][];
  summaryLines?: string[];
  limitations?: string;
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Kop Instansi
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(options.settings.namaPemda.toUpperCase(), pageWidth / 2, 14, { align: 'center' });
  doc.setFontSize(13);
  doc.text(options.settings.namaInstansi.toUpperCase(), pageWidth / 2, 20, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(options.settings.alamatInstansi, pageWidth / 2, 25, { align: 'center' });

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.7);
  doc.line(14, 28, pageWidth - 14, 28);
  doc.setLineWidth(0.2);
  doc.line(14, 29.2, pageWidth - 14, 29.2);

  // Title & Metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(options.title, 14, 37);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const sourceLabel =
    options.dataMode === 'RESMI'
      ? 'Sumber: Data Resmi Terimpor / SiRUP KLPD D98'
      : 'Sumber: DATA SIMULASI DEMONSTRASI (Bukan Data Resmi Pemkab Karawang)';
  doc.text(`${options.subtitle}  |  ${sourceLabel}  |  Dicetak: ${formatDateTime(new Date().toISOString())}`, 14, 42);

  let startY = 47;
  if (options.summaryLines && options.summaryLines.length > 0) {
    doc.setFontSize(8.5);
    for (const line of options.summaryLines) {
      doc.text(`• ${line}`, 14, startY);
      startY += 4.5;
    }
    startY += 2;
  }

  autoTable(doc, {
    startY,
    head: [options.columns],
    body: options.rows,
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY) + 8;
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const note =
    options.limitations ||
    'Catatan Keterbatasan: Analisis risiko merupakan indikasi awal untuk verifikasi APIP, bukan kesimpulan pelanggaran atau tindak pidana korupsi.';
  doc.text(doc.splitTextToSize(note, pageWidth - 28), 14, Math.min(finalY, 192));

  doc.save(options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`);
}

export async function parseSpreadsheetFile(file: File): Promise<Record<string, unknown>[]> {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'json') {
    const text = await file.text();
    const parsed = JSON.parse(text) as unknown;
    if (Array.isArray(parsed)) return parsed as Record<string, unknown>[];
    if (typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { data?: unknown[] }).data)) {
      return (parsed as { data: Record<string, unknown>[] }).data;
    }
    throw new Error('Format JSON harus berupa array objek paket RUP atau objek dengan properti "data".');
  }
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) throw new Error('File Excel/CSV tidak memiliki worksheet.');
  const sheet = workbook.Sheets[firstSheet];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
}
