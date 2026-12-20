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
      'إظهار الاسم واللوغو بالمقدمة لمدة 30 يوم',
      'عرض معرض صور الأعمال وسعر النقطة',
      'تفعيل شارة التوفر وتلقي طلبات أصحاب المنازل',
    ],
  },
  {
    id: 'electrician_pro',
    titleAr: 'اشتراك الكهربائي المميز (شهري)',
    priceIqd: 10000,
    durationDays: 30,
    targetRole: 'electrician',
    featuresAr: [
      'الظهور بالصفوف الأولى في دليل الكهربائيين',
      'إظهار الاسم واللوغو الخاص بيك بشكل كامل',
      'أولوية عند تصفية المحافظات',
    ],
  },
  {
    id: 'company_monthly',
    titleAr: 'اشتراك شركة الكهربائيات (شهري)',
    priceIqd: 25000,
    durationDays: 30,
    targetRole: 'company',
    featuresAr: [
      'نشر موادك من الجرد مباشرةً في السوق العام',
      'عرض رقم الاتصال وواتساب والأسعار لكل المحافظات',
      'عند انتهاء الاشتراك تختفي المنشورات مؤقتاً وتعود عند التجديد',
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

export async function adminUpdateUserSubscription(params: {
  uid: string;
  action: 'activate_30d' | 'expire' | 'reject';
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
