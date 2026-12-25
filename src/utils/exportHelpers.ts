import { jsPDF } from 'jspdf';
import { toPng } from 'html-to-image';
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { DebtEntry } from '../components/DebtLedgerWorkspace';
import { APP_NAME, getBrandingFooterText } from '../config/branding';
import { loadWorkshopSettings } from './workshopSettings';

const DESIGNER_FOOTER_TEXT = getBrandingFooterText();

export function getPdfOwnerHeaderLine(): string {
  const s = loadWorkshopSettings();
  const parts = [s.workshopName || APP_NAME];
  if (s.ownerDisplayName?.trim() && s.ownerDisplayName.trim() !== 'كهربائي محترف') {
    parts.push(s.ownerDisplayName.trim());
  }
  if (s.ownerPhone?.trim()) {
    parts.push(s.ownerPhone.trim());
  }
  return parts.join(' | ');
}

export function drawOwnerAvatarOnCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  onDone?: () => void
): boolean {
  const s = loadWorkshopSettings();
  const src = s.avatarDataUrl || '';
  if (!src) {
    onDone?.();
    return false;
  }
  const img = new Image();
  img.onload = () => {
    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, size, size, 12);
    } else {
      ctx.rect(x, y, size, size);
    }
    ctx.clip();
    ctx.drawImage(img, x, y, size, size);
    ctx.restore();
    onDone?.();
  };
  img.onerror = () => onDone?.();
  img.src = src;
  return true;
}

export const EXPORT_FEEDBACK_EVENT = 'workshop-export-feedback';

export interface ExportFeedbackDetail {
  phase: 'loading' | 'done' | 'error';
  message?: string;
  fileName?: string;
  shareText?: string;
  showQuickShare?: boolean;
  onReshare?: () => void;
  onRedownload?: () => void;
  onShareWhatsApp?: () => void;
  onShareTelegram?: () => void;
}

export function emitExportFeedback(detail: ExportFeedbackDetail): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EXPORT_FEEDBACK_EVENT, { detail }));
  }
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('تعذر تحويل الملف'));
    reader.readAsDataURL(blob);
  });
}

interface NativeFileSharePlugin {
  saveFile: (opts: {
    base64: string;
    fileName: string;
    mimeType: string;
  }) => Promise<{ saved: boolean; uri?: string; location?: string }>;
  shareFile: (opts: {
    base64: string;
    fileName: string;
    mimeType: string;
    title?: string;
    text?: string;
    target?: 'system' | 'whatsapp' | 'telegram';
  }) => Promise<{ shared: boolean; targetUsed?: string }>;
  openExternalShareApp: (opts: {
    target: 'whatsapp' | 'telegram';
    text: string;
  }) => Promise<{ opened: boolean }>;
}

const NativeFileShare = registerPlugin<NativeFileSharePlugin>('NativeFileShare');

function pdfToStrictBlob(pdf: jsPDF): Blob {
  const buffer = pdf.output('arraybuffer');
  return new Blob([buffer], { type: 'application/pdf' });
}

function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
}

export async function openExternalShareText(
  target: 'whatsapp' | 'telegram',
  text: string
): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await NativeFileShare.openExternalShareApp({ target, text });
      return;
    } catch {
      // Fallback below
    }
  }

  const encoded = encodeURIComponent(text);
  if (target === 'telegram') {
    if (isMobileBrowser()) {
      window.location.href = `tg://msg?text=${encoded}`;
      return;
    }
    window.open(`https://t.me/share/url?url=&text=${encoded}`, '_blank', 'noopener,noreferrer');
    return;
  }

  if (isMobileBrowser()) {
    window.location.href = `whatsapp://send?text=${encoded}`;
    return;
  }
  window.open(`https://wa.me/?text=${encoded}`, '_blank', 'noopener,noreferrer');
}

async function saveBlobDirectly(
  blob: Blob,
  fileName: string,
  mimeType = blob.type || 'application/octet-stream'
): Promise<{ mode: 'saved_native' | 'downloaded'; location?: string }> {
  const strictBlob = blob.type === mimeType ? blob : new Blob([blob], { type: mimeType });

  if (Capacitor.isNativePlatform()) {
    try {
      const base64 = await blobToBase64(strictBlob);
      const res = await NativeFileShare.saveFile({
        base64,
        fileName,
        mimeType,
      });
      if (res?.saved) {
        return { mode: 'saved_native', location: res.location };
      }
    } catch {
      // Fallback to browser download below
    }
  }

  const url = URL.createObjectURL(strictBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  return { mode: 'downloaded' };
}

export async function shareBlobNativeOrWeb(
  blob: Blob,
  fileName: string,
  mimeType: string,
  title: string,
  text?: string,
  autoDownloadFallback = true,
  target: 'system' | 'whatsapp' | 'telegram' = 'system'
): Promise<'shared' | 'downloaded' | 'ready'> {
  const strictBlob = blob.type === mimeType ? blob : new Blob([blob], { type: mimeType });

  if (Capacitor.isNativePlatform()) {
    try {
      const base64 = await blobToBase64(strictBlob);
      await NativeFileShare.shareFile({
        base64,
        fileName,
        mimeType,
        title,
        text: text || '',
        target,
      });
      return 'shared';
    } catch {
      // Fall through to Web Share / download fallback
    }
  }

  try {
    const file = new File([strictBlob], fileName, { type: mimeType });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      (typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] }))
    ) {
      await navigator.share({ title, text, files: [file] });
      return 'shared';
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'shared';
    }
  }

  if (autoDownloadFallback) {
    await saveBlobDirectly(strictBlob, fileName, mimeType);
    if (target === 'whatsapp' || target === 'telegram') {
      emitExportFeedback({
        phase: 'done',
        fileName,
        message:
          'تم تنزيل الملف بالهاتف — المتصفح لا يدعم إرفاق PDF مباشرة، أرفقه من التنزيلات داخل التطبيق',
        showQuickShare: false,
      });
    }
    return 'downloaded';
  }
  return 'ready';
}

export const PAPER_DIMENSIONS = {
  A4: { widthMm: 297, heightMm: 210, widthPx: 1485, heightPx: 1050, cols: 8, rows: 6 },
  A3: { widthMm: 420, heightMm: 297, widthPx: 2100, heightPx: 1485, cols: 12, rows: 8 },
} as const;

export function downloadPdfBlob(pdf: jsPDF, fileName: string): void {
  const safeFileName = (fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`)
    .replace(/[\\/:*?"<>|]+/g, '_')
    .trim();
  try {
    const blob = pdfToStrictBlob(pdf);
    const shareText = `${safeFileName}\n${DESIGNER_FOOTER_TEXT}`;
    void saveBlobDirectly(blob, safeFileName, 'application/pdf').then((result) => {
      emitExportFeedback({
        phase: 'done',
        fileName: safeFileName,
        message:
          result.mode === 'saved_native'
            ? 'تم حفظ PDF في التنزيلات (Downloads/Kahrabji)'
            : 'تم تنزيل ملف PDF بالهاتف',
        showQuickShare: true,
        shareText,
        onRedownload: () => {
          void saveBlobDirectly(blob, safeFileName, 'application/pdf');
        },
        onReshare: () => {
          void shareBlobNativeOrWeb(blob, safeFileName, 'application/pdf', safeFileName, DESIGNER_FOOTER_TEXT, true, 'system');
        },
        onShareWhatsApp: () => {
          void shareBlobNativeOrWeb(blob, safeFileName, 'application/pdf', safeFileName, DESIGNER_FOOTER_TEXT, true, 'whatsapp');
        },
        onShareTelegram: () => {
          void shareBlobNativeOrWeb(blob, safeFileName, 'application/pdf', safeFileName, DESIGNER_FOOTER_TEXT, true, 'telegram');
        },
      });
    });
  } catch (err) {
    emitExportFeedback({
      phase: 'error',
      message: err instanceof Error ? err.message : 'تعذر تنزيل ملف PDF',
    });
  }
}

async function dataUrlToFile(dataUrl: string, fileName: string, mimeType: string): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], fileName, { type: mimeType });
}

export async function shareOrDownloadDataUrl(
  dataUrl: string,
  fileName: string,
  title: string,
  text?: string
): Promise<'shared' | 'downloaded' | 'ready'> {
  const file = await dataUrlToFile(dataUrl, fileName, 'image/png');
  emitExportFeedback({
    phase: 'done',
    fileName,
    message: 'اختر طريقة المشاركة',
    showQuickShare: true,
    shareText: text || `${title} — ${DESIGNER_FOOTER_TEXT}`,
    onRedownload: () => {
      void saveBlobDirectly(file, fileName, 'image/png');
    },
    onReshare: () => {
      void shareBlobNativeOrWeb(file, fileName, 'image/png', title, text, true, 'system');
    },
    onShareWhatsApp: () => {
      void shareBlobNativeOrWeb(file, fileName, 'image/png', title, text, true, 'whatsapp');
    },
    onShareTelegram: () => {
      void shareBlobNativeOrWeb(file, fileName, 'image/png', title, text, true, 'telegram');
    },
  });
  return 'ready';
}

export async function shareOrDownloadPdf(
  pdf: jsPDF,
  fileName: string,
  title: string,
  text?: string,
  _autoDownloadFallback = true
): Promise<'shared' | 'downloaded' | 'ready'> {
  const safeFileName = (fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`)
    .replace(/[\\/:*?"<>|]+/g, '_')
    .trim();
  const blob = pdfToStrictBlob(pdf);
  emitExportFeedback({
    phase: 'done',
    fileName: safeFileName,
    message: 'اختر طريقة إرسال ملف PDF',
    showQuickShare: true,
    shareText: text || `${title} — ${DESIGNER_FOOTER_TEXT}`,
    onRedownload: () => {
      void saveBlobDirectly(blob, safeFileName, 'application/pdf').then((result) => {
        emitExportFeedback({
          phase: 'done',
          fileName: safeFileName,
          message:
            result.mode === 'saved_native'
              ? 'تم حفظ PDF في التنزيلات (Downloads/Kahrabji)'
              : 'تم تنزيل ملف PDF بالهاتف',
          showQuickShare: false,
        });
      });
    },
    onReshare: () => {
      void shareBlobNativeOrWeb(blob, safeFileName, 'application/pdf', title, text, true, 'system');
    },
    onShareWhatsApp: () => {
      void shareBlobNativeOrWeb(blob, safeFileName, 'application/pdf', title, text, true, 'whatsapp');
    },
    onShareTelegram: () => {
      void shareBlobNativeOrWeb(blob, safeFileName, 'application/pdf', title, text, true, 'telegram');
    },
  });
  return 'ready';
}

export async function exportEngineeringSheetFile(
  sheetElement: HTMLElement,
  paperSize: 'A4' | 'A3',
  fileBaseName: string,
  format: 'pdf' | 'png' | 'share'
): Promise<'shared' | 'downloaded' | 'ready' | void> {
  const dims = PAPER_DIMENSIONS[paperSize];
  const prevDark = document.documentElement.classList.contains('dark');

  emitExportFeedback({
    phase: 'loading',
    message: format === 'png' ? 'جاري حفظ الصورة...' : 'جاري تجهيز ملف PDF...',
  });

  if (prevDark) {
    document.documentElement.classList.remove('dark');
  }
  sheetElement.setAttribute('data-exporting', 'true');

  try {
    await nextFrame();
    if (document.fonts?.ready) {
      await document.fonts.ready.catch(() => undefined);
    }

    const scale = 1.5;
    const dataUrl = await toPng(sheetElement, {
      width: dims.widthPx,
      height: dims.heightPx,
      canvasWidth: Math.round(dims.widthPx * scale),
      canvasHeight: Math.round(dims.heightPx * scale),
      pixelRatio: scale,
      backgroundColor: '#ffffff',
      skipFonts: true,
      fontEmbedCSS: '',
      style: {
        transform: 'none',
        transformOrigin: '0 0',
        margin: '0',
      },
      filter: (node) => {
        if (node instanceof HTMLElement && node.classList.contains('export-exclude')) {
          return false;
        }
        return true;
      },
    });

    const safeName = (fileBaseName || 'schematic').replace(/[\\/:*?"<>|]+/g, '-').trim();

    if (format === 'png') {
      return await shareOrDownloadDataUrl(
        dataUrl,
        `${safeName}_${paperSize}.png`,
        safeName,
        `${safeName} (${paperSize}) — ${DESIGNER_FOOTER_TEXT}`
      );
    }

    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: paperSize.toLowerCase() as 'a4' | 'a3',
    });
    pdf.addImage(dataUrl, 'PNG', 0, 0, dims.widthMm, dims.heightMm, undefined, 'FAST');

    if (format === 'share') {
      return await shareOrDownloadPdf(
        pdf,
        `${safeName}_${paperSize}.pdf`,
        safeName,
        `${safeName} (${paperSize}) — ${DESIGNER_FOOTER_TEXT}`
      );
    }

    downloadPdfBlob(pdf, `${safeName}_${paperSize}.pdf`);
    return 'downloaded';
  } catch (err) {
    emitExportFeedback({
      phase: 'error',
      message: err instanceof Error ? err.message : 'تعذر تصدير الملف',
    });
  } finally {
    sheetElement.removeAttribute('data-exporting');
    if (prevDark) {
      document.documentElement.classList.add('dark');
    }
  }
}

function buildDebtLedgerPdf(
  entries: DebtEntry[],
  summary: {
    receivableRemaining: number;
    payableRemaining: number;
    netBalance: number;
  },
  filterLabel = 'الكل'
): { pdf: jsPDF; today: string } {
  const PAGE_W = 1240;
  const PAGE_H = 1754; // A4 portrait ratio at ~150dpi
  const ROW_H = 54;
  const MARGIN_X = 48;

  const formatMoney = (n: number) => `${Math.round(n).toLocaleString('en-US')} د.ع`;
  const today = new Date().toISOString().slice(0, 10);

  const renderPageCanvas = (
    pageEntries: DebtEntry[],
    startIdx: number,
    pageNum: number,
    totalPages: number,
    isFirstPage: boolean
  ) => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    // Top Header Banner
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, PAGE_W, 118);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.font = 'bold 32px Cairo, Readex Pro, Tahoma, Arial';
    ctx.fillText(`سجل الديون والحسابات — ${getPdfOwnerHeaderLine()}`, PAGE_W - MARGIN_X, 54);

    ctx.fillStyle = '#dbeafe';
    ctx.font = '20px Cairo, Readex Pro, Tahoma, Arial';
    ctx.fillText(
      `التاريخ: ${today}   |   التصفية: ${filterLabel}   |   عدد القيود: ${entries.length}`,
      PAGE_W - MARGIN_X,
      94
    );

    let yCursor = 146;

    if (isFirstPage) {
      // Summary Boxes (لي / عليّ / المتبقي)
      const boxGap = 20;
      const boxW = (PAGE_W - MARGIN_X * 2 - boxGap * 2) / 3;
      const cards = [
        {
          title: 'لي (مستحقات عند الزبائن)',
          val: formatMoney(summary.receivableRemaining),
          bg: '#ecfdf5',
          border: '#10b981',
          color: '#065f46',
        },
        {
          title: 'عليّ (مستحقات للمحلات/العمال)',
          val: formatMoney(summary.payableRemaining),
          bg: '#fff1f2',
          border: '#f43f5e',
          color: '#9f1239',
        },
        {
          title: 'الصافي المتبقي',
          val: `${summary.netBalance >= 0 ? '+' : ''}${formatMoney(summary.netBalance)}`,
          bg: '#eff6ff',
          border: '#3b82f6',
          color: '#1e3a8a',
        },
      ];

      cards.forEach((c, idx) => {
        const bx = PAGE_W - MARGIN_X - (idx + 1) * boxW - idx * boxGap;
        ctx.fillStyle = c.bg;
        ctx.strokeStyle = c.border;
        ctx.lineWidth = 2;
        ctx.fillRect(bx, yCursor, boxW, 92);
        ctx.strokeRect(bx, yCursor, boxW, 92);

        ctx.fillStyle = c.color;
        ctx.textAlign = 'right';
        ctx.font = 'bold 18px Cairo, Readex Pro, Tahoma, Arial';
        ctx.fillText(c.title, bx + boxW - 18, yCursor + 34);

        ctx.font = 'bold 26px IBM Plex Mono, Cairo, Tahoma, Arial';
        ctx.fillText(c.val, bx + boxW - 18, yCursor + 74);
      });

      yCursor += 120;
    }

    // Table Header
    ctx.fillStyle = '#e0e7ff';
    ctx.fillRect(MARGIN_X, yCursor, PAGE_W - MARGIN_X * 2, 48);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(MARGIN_X, yCursor, PAGE_W - MARGIN_X * 2, 48);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 18px Cairo, Readex Pro, Tahoma, Arial';
    ctx.textAlign = 'right';
    ctx.fillText('#', PAGE_W - MARGIN_X - 14, yCursor + 30);
    ctx.fillText('النوع', PAGE_W - MARGIN_X - 58, yCursor + 30);
    ctx.fillText('الاسم', PAGE_W - MARGIN_X - 135, yCursor + 30);
    ctx.fillText('المشروع / السبب', PAGE_W - MARGIN_X - 375, yCursor + 30);
    ctx.fillText('الكلي', 485, yCursor + 30);
    ctx.fillText('الواصل', 345, yCursor + 30);
    ctx.fillText('المتبقي', 205, yCursor + 30);

    yCursor += 48;

    if (pageEntries.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'center';
      ctx.font = '22px Cairo, Readex Pro, Tahoma, Arial';
      ctx.fillText('لا توجد قيود مسجلة في هذه القائمة', PAGE_W / 2, yCursor + 80);
    } else {
      pageEntries.forEach((item, idx) => {
        const y = yCursor + idx * ROW_H;
        const rem = Math.max(0, item.totalAmount - item.paidAmount);
        if (idx % 2 === 1) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(MARGIN_X, y, PAGE_W - MARGIN_X * 2, ROW_H);
        }
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.strokeRect(MARGIN_X, y, PAGE_W - MARGIN_X * 2, ROW_H);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#334155';
        ctx.font = 'bold 17px IBM Plex Mono, Cairo, Arial';
        ctx.fillText(String(startIdx + idx + 1), PAGE_W - MARGIN_X - 14, y + 34);

        ctx.fillStyle = item.direction === 'receivable' ? '#047857' : '#be123c';
        ctx.font = 'bold 17px Cairo, Readex Pro, Tahoma, Arial';
        ctx.fillText(
          item.direction === 'receivable' ? 'لي' : 'عليّ',
          PAGE_W - MARGIN_X - 58,
          y + 34
        );

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 18px Cairo, Readex Pro, Tahoma, Arial';
        ctx.fillText((item.personName || '').slice(0, 22), PAGE_W - MARGIN_X - 135, y + 34);

        ctx.fillStyle = '#475569';
        ctx.font = '16px Cairo, Readex Pro, Tahoma, Arial';
        ctx.fillText(
          `${(item.projectOrReason || '').slice(0, 26)} · ${item.date}`,
          PAGE_W - MARGIN_X - 375,
          y + 34
        );

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 17px IBM Plex Mono, Cairo, Arial';
        ctx.fillText(formatMoney(item.totalAmount), 485, y + 34);

        ctx.fillStyle = '#0f766e';
        ctx.fillText(formatMoney(item.paidAmount), 345, y + 34);

        ctx.fillStyle = rem === 0 ? '#94a3b8' : item.direction === 'receivable' ? '#047857' : '#be123c';
        ctx.fillText(formatMoney(rem), 205, y + 34);
      });
    }

    // Bottom Designer Footer
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, PAGE_H - 64, PAGE_W, 64);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px Cairo, Readex Pro, Tahoma, Arial';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${DESIGNER_FOOTER_TEXT}   •   صفحة ${pageNum} من ${totalPages}`,
      PAGE_W / 2,
      PAGE_H - 25
    );

    return canvas.toDataURL('image/jpeg', 0.86);
  };

  const firstPageCapacity = 23;
  const otherPageCapacity = 26;
  const chunks: { list: DebtEntry[]; startIdx: number }[] = [];

  if (entries.length === 0) {
    chunks.push({ list: [], startIdx: 0 });
  } else {
    chunks.push({ list: entries.slice(0, firstPageCapacity), startIdx: 0 });
    let offset = firstPageCapacity;
    while (offset < entries.length) {
      chunks.push({
        list: entries.slice(offset, offset + otherPageCapacity),
        startIdx: offset,
      });
      offset += otherPageCapacity;
    }
  }

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  chunks.forEach((chunk, i) => {
    const imgData = renderPageCanvas(chunk.list, chunk.startIdx, i + 1, chunks.length, i === 0);
    if (!imgData) return;
    if (i > 0) pdf.addPage('a4', 'portrait');
    pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  });

  return { pdf, today };
}

export function exportDebtLedgerToPdf(
  entries: DebtEntry[],
  summary: {
    receivableRemaining: number;
    payableRemaining: number;
    netBalance: number;
  },
  filterLabel = 'الكل'
): void {
  const { pdf, today } = buildDebtLedgerPdf(entries, summary, filterLabel);
  downloadPdfBlob(pdf, `كشف-الديون-${today}.pdf`);
}

export async function shareDebtLedgerPdf(
  entries: DebtEntry[],
  summary: {
    receivableRemaining: number;
    payableRemaining: number;
    netBalance: number;
  },
  filterLabel = 'الكل'
): Promise<'shared' | 'downloaded' | 'ready'> {
  const { pdf, today } = buildDebtLedgerPdf(entries, summary, filterLabel);
  return await shareOrDownloadPdf(
    pdf,
    `كشف-الديون-${today}.pdf`,
    'سجل الديون والحسابات',
    `كشف الديون والحسابات (${filterLabel}) — ${DESIGNER_FOOTER_TEXT}`
  );
}

export interface InventoryExportRow {
  name: string;
  categoryLabel: string;
  spec: string;
  qty: number;
  unit: string;
  supplierOrNote: string;
  priceText: string;
}

export function exportInventoryListToPdf(
  title: string,
  subtitle: string,
  rows: InventoryExportRow[],
  summaryTotalText?: string
): void {
  const PAGE_W = 1240;
  const PAGE_H = 1754;
  const ROW_H = 52;
  const MARGIN_X = 48;
  const today = new Date().toISOString().slice(0, 10);

  const renderPage = (
    pageRows: InventoryExportRow[],
    startIdx: number,
    pageNum: number,
    totalPages: number
  ) => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, PAGE_W, 118);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.font = 'bold 30px Cairo, Readex Pro, Tahoma, Arial';
    ctx.fillText(title, PAGE_W - MARGIN_X, 52);

    ctx.fillStyle = '#dbeafe';
    ctx.font = '19px Cairo, Readex Pro, Tahoma, Arial';
    ctx.fillText(
      `${subtitle}   |   التاريخ: ${today}   |   عدد البنود: ${rows.length}`,
      PAGE_W - MARGIN_X,
      92
    );

    let yCursor = 144;

    if (pageNum === 1 && summaryTotalText) {
      ctx.fillStyle = '#eff6ff';
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 2;
      ctx.fillRect(MARGIN_X, yCursor, PAGE_W - MARGIN_X * 2, 58);
      ctx.strokeRect(MARGIN_X, yCursor, PAGE_W - MARGIN_X * 2, 58);
      ctx.fillStyle = '#1e3a8a';
      ctx.textAlign = 'right';
      ctx.font = 'bold 21px Cairo, Readex Pro, Tahoma, Arial';
      ctx.fillText(summaryTotalText, PAGE_W - MARGIN_X - 20, yCursor + 36);
      yCursor += 76;
    }

    ctx.fillStyle = '#e0e7ff';
    ctx.fillRect(MARGIN_X, yCursor, PAGE_W - MARGIN_X * 2, 46);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(MARGIN_X, yCursor, PAGE_W - MARGIN_X * 2, 46);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 17px Cairo, Readex Pro, Tahoma, Arial';
    ctx.textAlign = 'right';
    ctx.fillText('#', PAGE_W - MARGIN_X - 14, yCursor + 29);
    ctx.fillText('المادة والمواصفات', PAGE_W - MARGIN_X - 58, yCursor + 29);
    ctx.fillText('الصنف', PAGE_W - MARGIN_X - 490, yCursor + 29);
    ctx.fillText('المورد / الملاحظة', PAGE_W - MARGIN_X - 690, yCursor + 29);
    ctx.fillText('الكمية', 290, yCursor + 29);
    ctx.fillText('السعر', 165, yCursor + 29);

    yCursor += 46;

    if (pageRows.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'center';
      ctx.font = '22px Cairo, Readex Pro, Tahoma, Arial';
      ctx.fillText('لا توجد مواد مسجلة في هذه القائمة', PAGE_W / 2, yCursor + 80);
    } else {
      pageRows.forEach((row, idx) => {
        const y = yCursor + idx * ROW_H;
        if (idx % 2 === 1) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(MARGIN_X, y, PAGE_W - MARGIN_X * 2, ROW_H);
        }
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.strokeRect(MARGIN_X, y, PAGE_W - MARGIN_X * 2, ROW_H);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#334155';
        ctx.font = 'bold 16px IBM Plex Mono, Cairo, Arial';
        ctx.fillText(String(startIdx + idx + 1), PAGE_W - MARGIN_X - 14, y + 32);

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 17px Cairo, Readex Pro, Tahoma, Arial';
        const mainText = row.spec ? `${row.name} (${row.spec})` : row.name;
        ctx.fillText(mainText.slice(0, 38), PAGE_W - MARGIN_X - 58, y + 32);

        ctx.fillStyle = '#475569';
        ctx.font = '15px Cairo, Readex Pro, Tahoma, Arial';
        ctx.fillText(row.categoryLabel.slice(0, 18), PAGE_W - MARGIN_X - 490, y + 32);
        ctx.fillText(row.supplierOrNote.slice(0, 22), PAGE_W - MARGIN_X - 690, y + 32);

        ctx.fillStyle = '#1d4ed8';
        ctx.font = 'bold 17px IBM Plex Mono, Cairo, Arial';
        ctx.fillText(`${row.qty} ${row.unit}`, 290, y + 32);

        ctx.fillStyle = '#0f766e';
        ctx.font = 'bold 15px IBM Plex Mono, Cairo, Arial';
        ctx.fillText(row.priceText.slice(0, 16), 165, y + 32);
      });
    }

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, PAGE_H - 64, PAGE_W, 64);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px Cairo, Readex Pro, Tahoma, Arial';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${DESIGNER_FOOTER_TEXT}   •   صفحة ${pageNum} من ${totalPages}`,
      PAGE_W / 2,
      PAGE_H - 25
    );

    return canvas.toDataURL('image/jpeg', 0.86);
  };

  const firstPageCapacity = summaryTotalText ? 25 : 27;
  const otherPageCapacity = 27;
  const chunks: { list: InventoryExportRow[]; startIdx: number }[] = [];

  if (rows.length === 0) {
    chunks.push({ list: [], startIdx: 0 });
  } else {
    chunks.push({ list: rows.slice(0, firstPageCapacity), startIdx: 0 });
    let offset = firstPageCapacity;
    while (offset < rows.length) {
      chunks.push({ list: rows.slice(offset, offset + otherPageCapacity), startIdx: offset });
      offset += otherPageCapacity;
    }
  }

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  chunks.forEach((chunk, i) => {
    const img = renderPage(chunk.list, chunk.startIdx, i + 1, chunks.length);
    if (!img) return;
    if (i > 0) pdf.addPage('a4', 'portrait');
    pdf.addImage(img, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  });

  const safeTitle = title.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 40);
  downloadPdfBlob(pdf, `${safeTitle}-${today}.pdf`);
}

export interface ReportExportRow {
  label: string;
  detail?: string;
  value: string;
  extra?: string;
}

function buildReportRowsPdf(
  title: string,
  subtitle: string,
  rows: ReportExportRow[],
  summaryCards: { label: string; value: string; tone?: 'blue' | 'emerald' | 'amber' | 'rose' }[] = []
): { pdf: jsPDF; safeTitle: string; today: string } {
  const PAGE_W = 1240;
  const PAGE_H = 1754;
  const ROW_H = 56;
  const MARGIN_X = 48;
  const today = new Date().toISOString().slice(0, 10);

  const tonePalette = {
    blue: { bg: '#eff6ff', border: '#3b82f6', text: '#1e3a8a' },
    emerald: { bg: '#ecfdf5', border: '#10b981', text: '#065f46' },
    amber: { bg: '#fffbeb', border: '#f59e0b', text: '#92400e' },
    rose: { bg: '#fff1f2', border: '#f43f5e', text: '#9f1239' },
  };

  const renderPage = (
    pageRows: ReportExportRow[],
    startIdx: number,
    pageNum: number,
    totalPages: number
  ) => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, PAGE_W, 118);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.font = 'bold 30px Cairo, Readex Pro, Tahoma, Arial';
    ctx.fillText(title, PAGE_W - MARGIN_X, 52);

    ctx.fillStyle = '#dbeafe';
    ctx.font = '19px Cairo, Readex Pro, Tahoma, Arial';
    ctx.fillText(`${subtitle}   |   التاريخ: ${today}`, PAGE_W - MARGIN_X, 92);

    let yCursor = 146;

    if (pageNum === 1 && summaryCards.length > 0) {
      const gap = 18;
      const count = Math.min(3, summaryCards.length);
      const boxW = (PAGE_W - MARGIN_X * 2 - gap * (count - 1)) / count;
      summaryCards.slice(0, count).forEach((card, idx) => {
        const pal = tonePalette[card.tone ?? 'blue'];
        const bx = PAGE_W - MARGIN_X - (idx + 1) * boxW - idx * gap;
        ctx.fillStyle = pal.bg;
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 2;
        ctx.fillRect(bx, yCursor, boxW, 88);
        ctx.strokeRect(bx, yCursor, boxW, 88);
        ctx.fillStyle = pal.text;
        ctx.textAlign = 'right';
        ctx.font = 'bold 17px Cairo, Readex Pro, Tahoma, Arial';
        ctx.fillText(card.label, bx + boxW - 18, yCursor + 32);
        ctx.font = 'bold 24px IBM Plex Mono, Cairo, Arial';
        ctx.fillText(card.value, bx + boxW - 18, yCursor + 68);
      });
      yCursor += 112;
    }

    ctx.fillStyle = '#e0e7ff';
    ctx.fillRect(MARGIN_X, yCursor, PAGE_W - MARGIN_X * 2, 46);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(MARGIN_X, yCursor, PAGE_W - MARGIN_X * 2, 46);
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'right';
    ctx.font = 'bold 18px Cairo, Readex Pro, Tahoma, Arial';
    ctx.fillText('#', PAGE_W - MARGIN_X - 14, yCursor + 30);
    ctx.fillText('البند', PAGE_W - MARGIN_X - 60, yCursor + 30);
    ctx.fillText('التفاصيل', PAGE_W - MARGIN_X - 490, yCursor + 30);
    ctx.fillText('القيمة', 250, yCursor + 30);
    yCursor += 46;

    if (pageRows.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'center';
      ctx.font = '22px Cairo, Readex Pro, Tahoma, Arial';
      ctx.fillText('لا توجد بنود مسجلة', PAGE_W / 2, yCursor + 80);
    } else {
      pageRows.forEach((row, idx) => {
        const y = yCursor + idx * ROW_H;
        if (idx % 2 === 1) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(MARGIN_X, y, PAGE_W - MARGIN_X * 2, ROW_H);
        }
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.strokeRect(MARGIN_X, y, PAGE_W - MARGIN_X * 2, ROW_H);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#334155';
        ctx.font = 'bold 16px IBM Plex Mono, Cairo, Arial';
        ctx.fillText(String(startIdx + idx + 1), PAGE_W - MARGIN_X - 14, y + 34);

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 18px Cairo, Readex Pro, Tahoma, Arial';
        ctx.fillText((row.label || '').slice(0, 34), PAGE_W - MARGIN_X - 60, y + 34);

        ctx.fillStyle = '#475569';
        ctx.font = '16px Cairo, Readex Pro, Tahoma, Arial';
        ctx.fillText((row.detail || row.extra || '').slice(0, 34), PAGE_W - MARGIN_X - 490, y + 34);

        ctx.fillStyle = '#1d4ed8';
        ctx.font = 'bold 17px IBM Plex Mono, Cairo, Arial';
        ctx.fillText((row.value || '').slice(0, 22), 250, y + 34);
      });
    }

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, PAGE_H - 64, PAGE_W, 64);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px Cairo, Readex Pro, Tahoma, Arial';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${DESIGNER_FOOTER_TEXT}   •   صفحة ${pageNum} من ${totalPages}`,
      PAGE_W / 2,
      PAGE_H - 25
    );

    return canvas.toDataURL('image/jpeg', 0.86);
  };

  const firstCap = summaryCards.length > 0 ? 23 : 26;
  const otherCap = 26;
  const chunks: { list: ReportExportRow[]; startIdx: number }[] = [];
  if (rows.length === 0) {
    chunks.push({ list: [], startIdx: 0 });
  } else {
    chunks.push({ list: rows.slice(0, firstCap), startIdx: 0 });
    let offset = firstCap;
    while (offset < rows.length) {
      chunks.push({ list: rows.slice(offset, offset + otherCap), startIdx: offset });
      offset += otherCap;
    }
  }

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  chunks.forEach((chunk, i) => {
    const img = renderPage(chunk.list, chunk.startIdx, i + 1, chunks.length);
    if (!img) return;
    if (i > 0) pdf.addPage('a4', 'portrait');
    pdf.addImage(img, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  });

  const safeTitle = title.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 40) || 'تقرير';
  return { pdf, safeTitle, today };
}

export function exportReportRowsToPdf(
  title: string,
  subtitle: string,
  rows: ReportExportRow[],
  summaryCards: { label: string; value: string; tone?: 'blue' | 'emerald' | 'amber' | 'rose' }[] = []
): void {
  emitExportFeedback({ phase: 'loading', message: 'جاري تجهيز ملف PDF...' });
  window.requestAnimationFrame(() => {
    try {
      const { pdf, safeTitle, today } = buildReportRowsPdf(title, subtitle, rows, summaryCards);
      downloadPdfBlob(pdf, `${safeTitle}-${today}.pdf`);
    } catch {
      emitExportFeedback({ phase: 'error', message: 'تعذر تجهيز ملف PDF' });
    }
  });
}

export async function shareReportRowsPdf(
  title: string,
  subtitle: string,
  rows: ReportExportRow[],
  summaryCards: { label: string; value: string; tone?: 'blue' | 'emerald' | 'amber' | 'rose' }[] = [],
  autoDownloadFallback = true
): Promise<'shared' | 'downloaded' | 'ready'> {
  emitExportFeedback({ phase: 'loading', message: 'جاري تجهيز الملف للمشاركة...' });
  await nextFrame();
  try {
    const { pdf, safeTitle, today } = buildReportRowsPdf(title, subtitle, rows, summaryCards);
    return await shareOrDownloadPdf(
      pdf,
      `${safeTitle}-${today}.pdf`,
      title,
      `${title} — ${DESIGNER_FOOTER_TEXT}`,
      autoDownloadFallback
    );
  } catch {
    emitExportFeedback({ phase: 'error', message: 'تعذر مشاركة ملف PDF' });
    return 'ready';
  }
}

export function exportInventoryListToCsv(
  fileName: string,
  rows: InventoryExportRow[]
): void {
  const escapeCsv = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const header = ['المادة', 'الصنف', 'المواصفات', 'الكمية', 'الوحدة', 'المورد / الملاحظة', 'السعر'];
  const lines = [
    header.map(escapeCsv).join(','),
    ...rows.map((r) =>
      [r.name, r.categoryLabel, r.spec, r.qty, r.unit, r.supplierOrNote, r.priceText]
        .map(escapeCsv)
        .join(',')
    ),
  ];
  const csvContent = '\uFEFF' + lines.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

