import { jsPDF } from 'jspdf';
import type {
  ElectricalFaultItem,
  FaultUsageMap,
} from '../types/faults';
import {
  FAULT_CATEGORY_MAP,
  faultNeedsHazardBanner,
  HAZARD_BANNER_TEXT,
  SEVERITY_META,
} from '../types/faults';
import type {
  FieldNote,
  NoteDraft,
} from '../types/notes';
import { getBrandingFooterText } from '../config/branding';
import {
  NOTE_COLOR_META,
  NOTE_TYPE_LABELS,
} from '../types/notes';
import type { InventoryItem } from '../types/inventory';
import { downloadPdfBlob, openExternalShareText } from './exportHelpers';

const NOTES_STORAGE_KEY = 'electrician_notes_v1';
const NOTE_DRAFT_KEY = 'electrician_note_draft_v1';
const CUSTOM_FAULTS_KEY = 'electrician_custom_faults_v1';
const FAULT_USAGE_KEY = 'electrician_fault_usage_v1';
const INVENTORY_ITEMS_KEY = 'electrician_inventory_items_v1';

// ================= NOTES CRUD =================
export function loadNotes(): FieldNote[] {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FieldNote[]) : [];
  } catch {
    return [];
  }
}

export const NOTES_UPDATED_EVENT = 'kahrabji-notes-updated';

export function saveNotes(list: FieldNote[]): void {
  try {
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NOTES_UPDATED_EVENT));
  }
}

export function loadNoteDraft(): NoteDraft | null {
  try {
    const raw = localStorage.getItem(NOTE_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as NoteDraft;
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    // ignore
  }
  return null;
}

export function saveNoteDraft(draft: NoteDraft | null): void {
  try {
    if (!draft) {
      localStorage.removeItem(NOTE_DRAFT_KEY);
    } else {
      localStorage.setItem(NOTE_DRAFT_KEY, JSON.stringify(draft));
    }
  } catch {
    // ignore
  }
}

// ================= CUSTOM FAULTS & USAGE =================
export function loadCustomFaults(): ElectricalFaultItem[] {
  try {
    const raw = localStorage.getItem(CUSTOM_FAULTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ElectricalFaultItem[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomFaults(list: ElectricalFaultItem[]): void {
  try {
    localStorage.setItem(CUSTOM_FAULTS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function loadFaultUsage(): FaultUsageMap {
  try {
    const raw = localStorage.getItem(FAULT_USAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as FaultUsageMap) : {};
  } catch {
    return {};
  }
}

export function saveFaultUsage(map: FaultUsageMap): void {
  try {
    localStorage.setItem(FAULT_USAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

// ================= IMAGE COMPRESSION =================
export function compressWorkshopImage(file: File, maxSide = 720, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('تعذر قراءة الصورة'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('تعذر تحميل الملف'));
    reader.readAsDataURL(file);
  });
}

// ================= TRANSFER CHECKLIST -> INVENTORY =================
export function transferNoteChecklistToInventory(note: FieldNote): number {
  const pending = (note.checklist ?? []).filter((item) => item.text.trim() && !item.done);
  if (pending.length === 0) return 0;

  let existing: InventoryItem[] = [];
  try {
    const raw = localStorage.getItem(INVENTORY_ITEMS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) existing = parsed as InventoryItem[];
    }
  } catch {
    existing = [];
  }

  const nowIso = new Date().toISOString().slice(0, 10);
  const added: InventoryItem[] = pending.map((task, idx) => ({
    id: `inv_note_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
    name: task.text.trim(),
    category: 'consumables',
    unit: 'قطعة',
    stockQty: 0,
    minThreshold: 1,
    requiredQty: 1,
    notes: `منقول من ملاحظة: ${note.title || 'قائمة مهام'}`,
    updatedAt: nowIso,
  }));

  try {
    localStorage.setItem(INVENTORY_ITEMS_KEY, JSON.stringify([...added, ...existing]));
  } catch {
    return 0;
  }
  return added.length;
}

// ================= TEXT & WHATSAPP SHARE =================
export function formatNoteShareText(note: FieldNote): string {
  const lines: string[] = [];
  lines.push(`*${note.title || NOTE_TYPE_LABELS[note.type]}*`);
  lines.push(`النوع: ${NOTE_TYPE_LABELS[note.type]} | الأهمية: ${NOTE_COLOR_META[note.color].label}`);
  if (note.clientName) lines.push(`الزبون: ${note.clientName}`);
  if (note.projectName) lines.push(`المشروع: ${note.projectName}`);
  if (note.location) lines.push(`الموقع: ${note.location}`);
  lines.push(`التاريخ: ${new Date(note.createdAt).toLocaleString('ar-IQ')}`);
  lines.push('----------------');

  if (note.text.trim()) lines.push(note.text.trim());

  if (note.type === 'checklist' && note.checklist?.length) {
    note.checklist.forEach((c) => {
      lines.push(`${c.done ? '☑' : '☐'} ${c.text}`);
    });
  }

  if (note.type === 'measurement' && note.measurement) {
    lines.push(
      `القياس (${note.measurement.pointName || 'نقطة الفحص'}): ${note.measurement.value} ${note.measurement.unit}`
    );
  }

  if (note.tags.length > 0) {
    lines.push(`الوسوم: ${note.tags.join(' ')}`);
  }

  lines.push('');
  lines.push(getBrandingFooterText());
  return lines.join('\n');
}

export function formatFaultShareText(fault: ElectricalFaultItem): string {
  const lines: string[] = [];
  if (faultNeedsHazardBanner(fault)) {
    lines.push(HAZARD_BANNER_TEXT);
    lines.push('');
  }
  lines.push(`*عطل: ${fault.name}*`);
  lines.push(
    `التصنيف: ${FAULT_CATEGORY_MAP[fault.category].label} | الخطورة: ${SEVERITY_META[fault.severity].label}`
  );
  lines.push(`الأعراض: ${fault.symptoms}`);
  lines.push('');
  lines.push('الأسباب الشائعة:');
  fault.causes.forEach((c, i) => lines.push(`${i + 1}. ${c}`));
  lines.push('');
  lines.push('خطوات الفحص:');
  fault.inspectionSteps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
  lines.push('');
  lines.push('العلاج:');
  fault.treatment.forEach((t, i) => lines.push(`${i + 1}. ${t}`));
  if (fault.tools.length > 0) {
    lines.push(`الأدوات المطلوبة: ${fault.tools.join('، ')}`);
  }
  if (fault.estimatedTime) {
    lines.push(`الوقت التقريبي: ${fault.estimatedTime}`);
  }
  if (fault.preventionTip) {
    lines.push(`نصيحة وقاية: ${fault.preventionTip}`);
  }
  lines.push('');
  lines.push(getBrandingFooterText());
  return lines.join('\n');
}

export async function shareTextViaWhatsAppOrSystem(title: string, text: string): Promise<'shared' | 'whatsapp' | 'copied'> {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('workshop-export-feedback', {
        detail: {
          phase: 'done',
          fileName: title,
          message: 'اختر طريقة المشاركة',
          showQuickShare: true,
          shareText: text,
          onReshare: () => {
            if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
              void navigator.share({ title, text }).catch(() => {
                // user cancelled
              });
            }
          },
          onRedownload: () => {
            if (typeof navigator !== 'undefined' && navigator.clipboard) {
              void navigator.clipboard.writeText(text).catch(() => {});
            }
          },
          onShareWhatsApp: () => {
            void openExternalShareText('whatsapp', text);
          },
          onShareTelegram: () => {
            void openExternalShareText('telegram', text);
          },
        },
      })
    );
    return 'shared';
  }
  return 'whatsapp';
}

// ================= ARABIC CANVAS PDF EXPORTER =================
function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

export function exportNotesToPdf(notes: FieldNote[], heading = 'تقرير الملاحظات الميدانية'): void {
  const PAGE_W = 1240;
  const PAGE_H = 1754;
  const MARGIN_X = 56;
  const MAX_W = PAGE_W - MARGIN_X * 2 - 44;
  const today = new Date().toISOString().slice(0, 10);

  const pages: HTMLCanvasElement[] = [];

  const createPageCanvas = (pageNum: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    // Header
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, PAGE_W, 118);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.font = 'bold 34px Noto Naskh Arabic, Tahoma, Arial';
    ctx.fillText(heading, PAGE_W - MARGIN_X, 56);
    ctx.fillStyle = '#dbeafe';
    ctx.font = '20px Noto Naskh Arabic, Tahoma, Arial';
    ctx.fillText(`عدد الملاحظات: ${notes.length}   |   التاريخ: ${today}   |   صفحة ${pageNum}`, PAGE_W - MARGIN_X, 94);

    return { canvas, ctx };
  };

  let pageNum = 1;
  let { canvas, ctx } = createPageCanvas(pageNum);
  let y = 152;

  const drawFooter = (targetCtx: CanvasRenderingContext2D) => {
    targetCtx.fillStyle = '#0f172a';
    targetCtx.fillRect(0, PAGE_H - 68, PAGE_W, 68);
    targetCtx.fillStyle = '#ffffff';
    targetCtx.font = 'bold 20px Noto Naskh Arabic, Tahoma, Arial';
    targetCtx.textAlign = 'center';
    targetCtx.fillText(getBrandingFooterText(), PAGE_W / 2, PAGE_H - 26);
  };

  const colorHex: Record<string, string> = {
    red: '#dc2626',
    yellow: '#d97706',
    green: '#059669',
    blue: '#2563eb',
  };

  for (const note of notes) {
    const bodyLines: string[] = [];
    if (note.text.trim()) {
      note.text.split('\n').forEach((para) => {
        ctx.font = '20px Noto Naskh Arabic, Tahoma, Arial';
        bodyLines.push(...wrapCanvasText(ctx, para, MAX_W));
      });
    }
    if (note.type === 'checklist' && note.checklist?.length) {
      note.checklist.forEach((c) => {
        ctx.font = '20px Noto Naskh Arabic, Tahoma, Arial';
        bodyLines.push(...wrapCanvasText(ctx, `${c.done ? '☑' : '☐'} ${c.text}`, MAX_W));
      });
    }
    if (note.type === 'measurement' && note.measurement) {
      bodyLines.push(
        `القياس: ${note.measurement.pointName || 'نقطة فحص'} = ${note.measurement.value} ${note.measurement.unit}`
      );
    }

    const blockH = 92 + Math.max(1, bodyLines.length) * 30 + (note.tags.length ? 28 : 0);
    if (y + blockH > PAGE_H - 96) {
      drawFooter(ctx);
      pages.push(canvas);
      pageNum += 1;
      const next = createPageCanvas(pageNum);
      canvas = next.canvas;
      ctx = next.ctx;
      y = 152;
    }

    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.fillRect(MARGIN_X, y, PAGE_W - MARGIN_X * 2, blockH);
    ctx.strokeRect(MARGIN_X, y, PAGE_W - MARGIN_X * 2, blockH);

    // Top color accent strip
    ctx.fillStyle = colorHex[note.color] || '#2563eb';
    ctx.fillRect(MARGIN_X, y, PAGE_W - MARGIN_X * 2, 7);

    // Title
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 24px Noto Naskh Arabic, Tahoma, Arial';
    ctx.fillText(
      `${note.pinned ? '📌 ' : ''}${note.title || NOTE_TYPE_LABELS[note.type]}`,
      PAGE_W - MARGIN_X - 22,
      y + 42
    );

    // Meta line
    ctx.fillStyle = '#475569';
    ctx.font = '16px Noto Naskh Arabic, Tahoma, Arial';
    const metaParts = [
      NOTE_TYPE_LABELS[note.type],
      NOTE_COLOR_META[note.color].label,
      note.clientName ? `الزبون: ${note.clientName}` : '',
      note.projectName ? `المشروع: ${note.projectName}` : '',
      note.location ? `الموقع: ${note.location}` : '',
      new Date(note.createdAt).toLocaleDateString('ar-IQ'),
      note.done ? 'تمت' : '',
    ].filter(Boolean);
    ctx.fillText(metaParts.join('  ·  '), PAGE_W - MARGIN_X - 22, y + 70);

    // Content lines
    ctx.fillStyle = '#1e293b';
    ctx.font = '20px Noto Naskh Arabic, Tahoma, Arial';
    let lineY = y + 102;
    for (const ln of bodyLines) {
      ctx.fillText(ln, PAGE_W - MARGIN_X - 22, lineY);
      lineY += 30;
    }

    if (note.tags.length > 0) {
      ctx.fillStyle = '#2563eb';
      ctx.font = 'bold 16px Noto Naskh Arabic, Tahoma, Arial';
      ctx.fillText(note.tags.join('  '), PAGE_W - MARGIN_X - 22, lineY + 8);
    }

    y += blockH + 22;
  }

  if (notes.length === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748b';
    ctx.font = '26px Noto Naskh Arabic, Tahoma, Arial';
    ctx.fillText('لا توجد ملاحظات مطابقة للتصدير', PAGE_W / 2, 340);
  }

  drawFooter(ctx);
  pages.push(canvas);

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  pages.forEach((p, idx) => {
    if (idx > 0) pdf.addPage('a4', 'portrait');
    pdf.addImage(p.toDataURL('image/png'), 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  });
  downloadPdfBlob(pdf, `notes-${today}.pdf`);
}
