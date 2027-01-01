import crypto from 'node:crypto';

export type PaymentProviderId = 'manual_superkey_qr' | 'qicard_api';

export type SubscriptionOrderStatus =
  | 'awaiting_payment'
  | 'pending_review'
  | 'correction_needed'
  | 'approved'
  | 'rejected';

export interface SubscriptionPlanRecord {
  id: string;
  nameAr: string;
  targetRole: 'electrician' | 'company';
  priceIqd: number;
  durationDays: number;
  featuresAr: string[];
  active: boolean;
  sortOrder: number;
  updatedAt: number;
}

export interface MerchantPaymentSettings {
  providerId: PaymentProviderId;
  merchantName: string;
  merchantQrDataUrl: string;
  merchantNoteAr: string;
  updatedAt: number;
  updatedByEmail?: string;
}

export interface CreateOrderInput {
  uid: string;
  email: string;
  displayName: string;
  role: 'electrician' | 'company';
  plan: SubscriptionPlanRecord;
  generateOrderNumber: () => Promise<string>;
}

export interface SubmitProofInput {
  transactionRef: string;
  receiptDataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
}

export interface NormalizedProof {
  transactionRef: string;
  transactionRefKey: string;
  receiptDataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
}

export interface AdminDecisionResult {
  nextStatus: SubscriptionOrderStatus;
  activatedStartAt?: number;
  activatedEndAt?: number;
  note?: string;
}

/**
 * Unified payment provider abstraction.
 * Today: manual_superkey_qr (QR + receipt proof + admin verification).
 * Future: plug in an API gateway provider implementing the same contract
 * without modifying UI screens or subscription entitlement code.
 */
export interface PaymentProvider {
  readonly id: PaymentProviderId;
  readonly displayNameAr: string;
  readonly requiresManualReview: boolean;
  createOrderDraft(input: CreateOrderInput): Promise<{
    orderNumber: string;
    provider: PaymentProviderId;
    initialStatus: SubscriptionOrderStatus;
    amountIqd: number;
    durationDays: number;
  }>;
  validateAndNormalizeProof(input: SubmitProofInput): {
    ok: true;
    proof: NormalizedProof;
  } | {
    ok: false;
    errorAr: string;
  };
  computeApprovalDecision(params: {
    now: number;
    currentExpiresAt: number;
    durationDays: number;
  }): AdminDecisionResult;
  computeRejectionDecision(reason: string): AdminDecisionResult;
  computeCorrectionDecision(note: string): AdminDecisionResult;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_RECEIPT_DATA_URL_LEN = 650_000; // ~480 KB binary after client compression
const MIN_TX_REF_LEN = 5;
const MAX_TX_REF_LEN = 40;

export function normalizeTransactionRefKey(raw: string): string {
  return raw
    .trim()
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\s\-_./#]+/g, '')
    .toUpperCase();
}

export function normalizeTransactionRefDisplay(raw: string): string {
  return raw
    .trim()
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/\s+/g, ' ')
    .slice(0, MAX_TX_REF_LEN);
}

export function generateCandidateOrderNumber(): string {
  const num = crypto.randomInt(1000, 99999);
  return `KH-${num}`;
}

export const manualSuperKeyQrProvider: PaymentProvider = {
  id: 'manual_superkey_qr',
  displayNameAr: 'سوبر كي (QR وتفعيل يدوي)',
  requiresManualReview: true,

  async createOrderDraft(input) {
    const orderNumber = await input.generateOrderNumber();
    return {
      orderNumber,
      provider: 'manual_superkey_qr',
      initialStatus: 'awaiting_payment',
      amountIqd: Math.max(0, Math.round(input.plan.priceIqd)),
      durationDays: Math.max(1, Math.round(input.plan.durationDays)),
    };
  },

  validateAndNormalizeProof(input) {
    const displayRef = normalizeTransactionRefDisplay(input.transactionRef || '');
    const key = normalizeTransactionRefKey(input.transactionRef || '');

    if (key.length < MIN_TX_REF_LEN || key.length > MAX_TX_REF_LEN) {
      return {
        ok: false,
        errorAr: `رقم العملية لازم يكون بين ${MIN_TX_REF_LEN} و${MAX_TX_REF_LEN} خانة (أرقام أو حروف إنكليزية).`,
      };
    }

    if (!/^[A-Z0-9]+$/.test(key)) {
      return {
        ok: false,
        errorAr: 'رقم العملية لازم يحتوي أرقام وحروف إنكليزية فقط بدون رموز غريبة.',
      };
    }

    const dataUrl = String(input.receiptDataUrl || '').trim();
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      return {
        ok: false,
        errorAr: 'لازم ترفع صورة وصل الدفع من الكاميرا أو المعرض.',
      };
    }

    const headerMatch = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,[A-Za-z0-9+/=]+$/);
    if (!headerMatch || !ALLOWED_IMAGE_MIMES.has(headerMatch[1])) {
      return {
        ok: false,
        errorAr: 'صيغة صورة الوصل غير مدعومة — استخدم JPG أو PNG أو WebP.',
      };
    }

    if (dataUrl.length > MAX_RECEIPT_DATA_URL_LEN) {
      return {
        ok: false,
        errorAr: 'حجم صورة الوصل كبير هواي — جرّب ترفعها مرة ثانية حتى تنضغط تلقائياً.',
      };
    }

    return {
      ok: true,
      proof: {
        transactionRef: displayRef,
        transactionRefKey: key,
        receiptDataUrl: dataUrl,
        mimeType: headerMatch[1] as 'image/jpeg' | 'image/png' | 'image/webp',
        sizeBytes: Math.round((dataUrl.length * 3) / 4),
      },
    };
  },

  computeApprovalDecision({ now, currentExpiresAt, durationDays }) {
    const safeDays = Math.max(1, Math.min(3650, Math.round(durationDays || 30)));
    const baseStart = currentExpiresAt > now ? currentExpiresAt : now;
    return {
      nextStatus: 'approved',
      activatedStartAt: now,
      activatedEndAt: baseStart + safeDays * 86_400_000,
    };
  },

  computeRejectionDecision(reason) {
    return {
      nextStatus: 'rejected',
      note: reason.trim().slice(0, 400),
    };
  },

  computeCorrectionDecision(note) {
    return {
      nextStatus: 'correction_needed',
      note: note.trim().slice(0, 400),
    };
  },
};

export function getActivePaymentProvider(): PaymentProvider {
  return manualSuperKeyQrProvider;
}
