import { auth } from '../firebase';
import { buildApiUrl } from '../utils/apiUrl';
import type {
  MerchantPaymentSettings,
  PaymentProviderId,
  SubscriptionAuditLogItem,
  SubscriptionOrder,
  SubscriptionPlanConfig,
  SubscriptionRecord,
  UserRole,
} from '../types/roles';

export interface SubscriptionPlanInfo {
  id: string;
  titleAr: string;
  priceIqd: number;
  durationDays: number;
  targetRole: UserRole;
  featuresAr: string[];
}

export const FREE_TRIAL_PLAN: SubscriptionPlanInfo = {
  id: 'electrician_trial',
  titleAr: 'فترة تجريبية مجانية للكهربائي',
  priceIqd: 0,
  durationDays: 30,
  targetRole: 'electrician',
  featuresAr: [
    'ظهور اسمك وصورتك واللوغو في دليل الكهربائيين',
    'الظهور بمقدمة القائمة ونتائج بحث أصحاب البيوت',
    'فتح قسم ATS وتلقي إشعارات الطلبات لمدة 30 يوم',
  ],
};

export interface ProofPayload {
  transactionRef: string;
  receiptDataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
}

/**
 * Unified client-side paymentProvider abstraction.
 * Today: manual_superkey_qr (QR + receipt image + tx number + admin review).
 * Future: swap implementation to a direct API gateway without changing UI screens.
 */
export interface ClientPaymentProvider {
  readonly id: PaymentProviderId;
  listPlans(): Promise<SubscriptionPlanConfig[]>;
  getPaymentSettings(): Promise<MerchantPaymentSettings>;
  createOrder(planId: string, role: 'electrician' | 'company'): Promise<{
    order: SubscriptionOrder;
    reused?: boolean;
  }>;
  submitProof(orderId: string, proof: ProofPayload): Promise<{
    order: SubscriptionOrder;
    messageAr: string;
  }>;
  listMyOrders(): Promise<SubscriptionOrder[]>;
  fetchReceiptImage(orderId: string): Promise<string>;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('سجّل دخولك بحساب Google أولاً حتى تكمل.');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

/**
 * Compress an uploaded image (receipt or merchant QR) on the client via Canvas
 * before sending it to the server so Firestore documents stay compact and fast.
 */
export async function compressImageForUpload(
  file: File,
  options: { maxDim?: number; maxDataUrlLen?: number; initialQuality?: number } = {}
): Promise<{
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
}> {
  const maxDim = options.maxDim ?? 1280;
  const maxLen = options.maxDataUrlLen ?? 580_000;
  const initialQuality = options.initialQuality ?? 0.78;

  if (!file.type.startsWith('image/')) {
    throw new Error('اختار ملف صورة صحيح (JPG أو PNG أو WebP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة الصورة المختارة.'));
    reader.readAsDataURL(file);
  });

  // Preserve crisp small PNG QR codes directly when already small
  if (
    file.type === 'image/png' &&
    rawDataUrl.startsWith('data:image/png;base64,') &&
    rawDataUrl.length <= Math.min(maxLen, 360_000)
  ) {
    return {
      dataUrl: rawDataUrl,
      mimeType: 'image/png',
      sizeBytes: Math.round((rawDataUrl.length * 3) / 4),
    };
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('تعذر معالجة الصورة المختارة.'));
    el.src = rawDataUrl;
  });

  let width = img.naturalWidth || img.width || 800;
  let height = img.naturalHeight || img.height || 800;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('المتصفح ما يدعم ضغط الصورة.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let quality = initialQuality;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > maxLen && quality > 0.35) {
    quality = Math.max(0.32, quality - 0.12);
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  if (dataUrl.length > maxLen) {
    const scale = 0.72;
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    dataUrl = canvas.toDataURL('image/jpeg', 0.55);
  }

  if (dataUrl.length > 640_000) {
    throw new Error('حجم الصورة بقى كبير بعد الضغط، جرّب صورة ثانية أوضح وأصغر.');
  }

  return {
    dataUrl,
    mimeType: 'image/jpeg',
    sizeBytes: Math.round((dataUrl.length * 3) / 4),
  };
}

export const paymentProvider: ClientPaymentProvider = {
  id: 'manual_superkey_qr',

  async listPlans() {
    const res = await fetch(buildApiUrl('/api/subscriptions/plans'));
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'تعذر تحميل الباقات حالياً.');
    return (data.plans ?? []) as SubscriptionPlanConfig[];
  },

  async getPaymentSettings() {
    const res = await fetch(buildApiUrl('/api/subscriptions/payment-settings'));
    const data = await res.json();
    if (!res.ok) {
      return {
        providerId: 'manual_superkey_qr',
        merchantName: 'كهربجي — سوبر كي',
        merchantQrDataUrl: '',
        merchantNoteAr: '',
        updatedAt: 0,
      };
    }
    return data as MerchantPaymentSettings;
  },

  async createOrder(planId, role) {
    const headers = await getAuthHeaders();
    const res = await fetch(buildApiUrl('/api/subscriptions/orders'), {
      method: 'POST',
      headers,
      body: JSON.stringify({ planId, role }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'تعذر إنشاء طلب الاشتراك.');
    return data as { order: SubscriptionOrder; reused?: boolean };
  },

  async submitProof(orderId, proof) {
    const headers = await getAuthHeaders();
    const res = await fetch(buildApiUrl(`/api/subscriptions/orders/${encodeURIComponent(orderId)}/proof`), {
      method: 'POST',
      headers,
      body: JSON.stringify(proof),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'تعذر إرسال صورة الوصل ورقم العملية.');
    return data as { order: SubscriptionOrder; messageAr: string };
  },

  async listMyOrders() {
    const headers = await getAuthHeaders();
    const res = await fetch(buildApiUrl('/api/subscriptions/my-orders'), { headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'تعذر تحميل طلباتك.');
    return (data.items ?? []) as SubscriptionOrder[];
  },

  async fetchReceiptImage(orderId) {
    const headers = await getAuthHeaders();
    const res = await fetch(buildApiUrl(`/api/subscriptions/orders/${encodeURIComponent(orderId)}/receipt`), {
      headers,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'تعذر فتح صورة الوصل.');
    return String(data.imageDataUrl || '');
  },
};

export async function fetchServerSubscriptionStatus(): Promise<{
  record: SubscriptionRecord | null;
  serverTime: number;
  providerId: PaymentProviderId;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl('/api/subscriptions/status'), { headers });
  if (!res.ok) {
    throw new Error('تعذر التحقق من حالة الاشتراك من السيرفر');
  }
  return res.json();
}

export async function startElectricianFreeTrial(): Promise<SubscriptionRecord> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl('/api/subscriptions/start-trial'), {
    method: 'POST',
    headers,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'تعذر تفعيل الفترة التجريبية');
  }
  return data.record;
}

export async function fetchServerSubscriptionPricing(): Promise<{
  electrician_pro: number;
  company_monthly: number;
  updatedAt: number;
}> {
  const res = await fetch(buildApiUrl('/api/subscriptions/pricing'));
  if (!res.ok) {
    return { electrician_pro: 2000, company_monthly: 10000, updatedAt: 0 };
  }
  return res.json();
}

export async function adminSaveServerSubscriptionPricing(pricing: {
  electrician_pro: number;
  company_monthly: number;
}): Promise<{ electrician_pro: number; company_monthly: number; updatedAt: number }> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl('/api/subscriptions/pricing'), {
    method: 'POST',
    headers,
    body: JSON.stringify(pricing),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'تعذر حفظ أسعار الاشتراك');
  return data;
}

export async function adminFetchAllSubscriptions(): Promise<SubscriptionRecord[]> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl('/api/subscriptions/admin-list'), { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'غير مصرح بعرض الاشتراكات');
  return data.items ?? [];
}

export async function adminUpdateUserSubscription(params: {
  uid: string;
  action: 'activate_30d' | 'grant_months' | 'expire' | 'reject';
  months?: number;
  planId?: string;
}): Promise<SubscriptionRecord> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl('/api/subscriptions/admin-update'), {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'تعذر تحديث الاشتراك');
  return data.record;
}

// ---- Admin Manual SuperKey QR Management ----
export async function adminFetchSubscriptionOrders(status = 'all'): Promise<SubscriptionOrder[]> {
  const headers = await getAuthHeaders();
  const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  const res = await fetch(buildApiUrl(`/api/subscriptions/admin/orders${qs}`), { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'تعذر تحميل طلبات الاشتراك');
  return (data.items ?? []) as SubscriptionOrder[];
}

export async function adminApproveSubscriptionOrder(orderId: string): Promise<{
  order: SubscriptionOrder;
  subscription: SubscriptionRecord;
  endDateStr: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    buildApiUrl(`/api/subscriptions/admin/orders/${encodeURIComponent(orderId)}/approve`),
    { method: 'POST', headers }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'تعذر تفعيل الطلب');
  return data;
}

export async function adminRejectSubscriptionOrder(
  orderId: string,
  reason: string
): Promise<SubscriptionOrder> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    buildApiUrl(`/api/subscriptions/admin/orders/${encodeURIComponent(orderId)}/reject`),
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ reason }),
    }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'تعذر رفض الطلب');
  return data.order;
}

export async function adminRequestOrderCorrection(
  orderId: string,
  note: string
): Promise<SubscriptionOrder> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    buildApiUrl(`/api/subscriptions/admin/orders/${encodeURIComponent(orderId)}/request-correction`),
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ note }),
    }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'تعذر إرسال طلب التصحيح');
  return data.order;
}

export async function adminListSubscriptionPlans(): Promise<SubscriptionPlanConfig[]> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl('/api/subscriptions/admin/plans'), { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'تعذر تحميل الباقات');
  return (data.items ?? []) as SubscriptionPlanConfig[];
}

export async function adminSaveSubscriptionPlan(
  plan: Partial<SubscriptionPlanConfig> & {
    nameAr: string;
    targetRole: 'electrician' | 'company';
    priceIqd: number;
    durationDays: number;
  }
): Promise<SubscriptionPlanConfig> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl('/api/subscriptions/admin/plans'), {
    method: 'POST',
    headers,
    body: JSON.stringify(plan),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'تعذر حفظ الباقة');
  return data.plan;
}

export async function adminDeleteSubscriptionPlan(planId: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    buildApiUrl(`/api/subscriptions/admin/plans/${encodeURIComponent(planId)}`),
    { method: 'DELETE', headers }
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || 'تعذر حذف الباقة');
  }
}

export async function adminSaveMerchantPaymentSettings(params: {
  merchantName: string;
  merchantQrDataUrl: string;
  merchantNoteAr: string;
}): Promise<MerchantPaymentSettings> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl('/api/subscriptions/admin/payment-settings'), {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'تعذر حفظ إعدادات سوبر كي');
  return data;
}

export async function adminFetchSubscriptionAuditLogs(): Promise<SubscriptionAuditLogItem[]> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl('/api/subscriptions/admin/audit-logs'), { headers });
  const data = await res.json();
  if (!res.ok) return [];
  return (data.items ?? []) as SubscriptionAuditLogItem[];
}

export async function adminRunSubscriptionReminders(): Promise<{
  scanned: number;
  reminded3dCount: number;
  expiredCount: number;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl('/api/subscriptions/admin/run-reminders'), {
    method: 'POST',
    headers,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'تعذر تشغيل التذكيرات');
  return data;
}

export function formatOrderStatusAr(status: SubscriptionOrder['status']): string {
  switch (status) {
    case 'awaiting_payment':
      return 'بانتظار الدفع';
    case 'pending_review':
      return 'قيد المراجعة';
    case 'correction_needed':
      return 'مطلوب تصحيح';
    case 'approved':
      return 'مفعّل';
    case 'rejected':
      return 'مرفوض';
    default:
      return status;
  }
}
