import { auth } from '../firebase';
import { buildApiUrl } from '../utils/apiUrl';
import type { SubscriptionRecord, UserRole } from '../types/roles';

export interface SubscriptionPlanInfo {
  id: 'electrician_trial' | 'electrician_pro' | 'company_monthly';
  titleAr: string;
  priceIqd: number;
  durationDays: number;
  targetRole: UserRole;
  featuresAr: string[];
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanInfo[] = [
  {
    id: 'electrician_trial',
    titleAr: 'فترة تجريبية مجانية للكهربائي',
    priceIqd: 0,
    durationDays: 30,
    targetRole: 'electrician',
    featuresAr: [
      'إظهار اسمك وصورتك الشخصية واللوغو في دليل الكهربائيين',
      'إظهار تقييمك وظهور حسابك في مقدمة القائمة (غير المشترك يكون في المؤخرة)',
      'الظهور في نتائج البحث عند بحث أصحاب المنازل عن كهربائي',
      'فتح قسم ATS وتلقي إشعارات طلبات أصحاب المنازل لمدة 30 يوم',
    ],
  },
  {
    id: 'electrician_pro',
    titleAr: 'اشتراك الكهربائي الشهري',
    priceIqd: 2000,
    durationDays: 30,
    targetRole: 'electrician',
    featuresAr: [
      'إظهار اسمك وصورتك الشخصية واللوغو في دليل الكهربائيين',
      'إظهار تقييمك وظهور حسابك في مقدمة القائمة (غير المشترك يكون في المؤخرة)',
      'الظهور في نتائج البحث عند بحث أصحاب المنازل عن كهربائي',
      'فتح قسم ATS ومحاكاة لوحات التحويل التلقائي 3D مع إشعارات الطلبات الفورية',
    ],
  },
  {
    id: 'company_monthly',
    titleAr: 'اشتراك المحلات والشركات (شهري)',
    priceIqd: 10000,
    durationDays: 30,
    targetRole: 'company',
    featuresAr: [
      'فتح قسم ATS ولوحات التحويل بالكامل',
      'نشر موادك من الجرد مباشرةً في السوق العام',
      'عرض رقم الاتصال وواتساب والأسعار لكل المحافظات مع إشعارات الطلبات',
    ],
  },
];

export interface CheckoutResult {
  mode: 'qicard_redirect' | 'pending_manual' | 'unconfigured';
  paymentUrl?: string;
  transactionId?: string;
  messageAr: string;
  record?: SubscriptionRecord;
}

/**
 * Decoupled payment provider adapter interface so QiCard gateway docs
 * can be plugged in later without touching UI or subscription verification code.
 */
export interface PaymentProviderAdapter {
  readonly providerName: string;
  createCheckout(planId: SubscriptionPlanInfo['id'], role: UserRole): Promise<CheckoutResult>;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('سجّل دخولك بحساب Google أولاً حتى نتحقق من اشتراكك بالسيرفر');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchServerSubscriptionStatus(): Promise<{
  record: SubscriptionRecord | null;
  serverTime: number;
  qicardConfigured: boolean;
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

export const qiCardPaymentService: PaymentProviderAdapter = {
  providerName: 'qicard',
  async createCheckout(planId, role) {
    const headers = await getAuthHeaders();
    const res = await fetch(buildApiUrl('/api/subscriptions/checkout'), {
      method: 'POST',
      headers,
      body: JSON.stringify({ planId, role }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || 'تعذر إنشاء طلب الدفع عبر كي كارد');
    }
    return data as CheckoutResult;
  },
};

export async function adminFetchAllSubscriptions(): Promise<SubscriptionRecord[]> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl('/api/subscriptions/admin-list'), { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'غير مصرح بعرض الاشتراكات');
  return data.items ?? [];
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

export async function adminUpdateUserSubscription(params: {
  uid: string;
  action: 'activate_30d' | 'grant_months' | 'expire' | 'reject';
  months?: number;
  planId?: SubscriptionPlanInfo['id'];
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
