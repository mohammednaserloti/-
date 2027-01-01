export type UserRole = 'electrician' | 'company' | 'homeowner';

export const ADMIN_EMAIL = 'mohammednaserloti.1@gmail.com';

export const OWNER_FREE_EMAILS = [
  'mohammednaserloti@gmail.com',
  'mohammednaserloti.1@gmail.com',
] as const;

export function isAlwaysFreeOwnerEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return OWNER_FREE_EMAILS.includes(normalized as (typeof OWNER_FREE_EMAILS)[number]);
}

export const USER_ROLE_LABELS_AR: Record<UserRole, string> = {
  electrician: 'كهربائي',
  company: 'شركة كهربائيات',
  homeowner: 'صاحب منزل',
};

export const USER_ROLE_DESCRIPTIONS_AR: Record<UserRole, string> = {
  electrician: 'حاسبة النقاط، المخططات، الديون، الزبائن، جرد المواد والظهور بدليل الكهربائيين',
  company: 'جرد الشركة، نشر المواد بالسوق، إدارة الإعلانات والطلبات الواردة',
  homeowner: 'تصفح السوق والكهربائيين، حاسبة تكلفة، حاسبة شمسية مبسطة وطلب كهربائي',
};

export const IRAQI_GOVERNORATES = [
  'بغداد',
  'البصرة',
  'نينوى',
  'أربيل',
  'النجف',
  'كربلاء',
  'بابل',
  'الأنبار',
  'ديالى',
  'واسط',
  'ذي قار',
  'ميسان',
  'المثنى',
  'القادسية',
  'صلاح الدين',
  'كركوك',
  'السليمانية',
  'دهوك',
] as const;

export const MARKET_CATEGORIES = [
  'الكل',
  'كيبلات وأسلاك',
  'سويتشات وبلكات',
  'قواطع ولوحات',
  'إنارة وسبوت لايت',
  'طاقة شمسية وبطاريات',
  'تأسيس وأنابيب',
  'معدات وأدوات',
  'أخرى',
] as const;

export type PhotoModerationStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface SubscriptionPricingConfig {
  electrician_pro: number;
  company_monthly: number;
  updatedAt: number;
}

export const DEFAULT_SUBSCRIPTION_PRICING: SubscriptionPricingConfig = {
  electrician_pro: 2000,
  company_monthly: 10000,
  updatedAt: 0,
};

export interface ElectricianProfile {
  uid: string;
  displayName: string;
  phone: string;
  publicContactConsent: boolean;
  governorate: string;
  bio: string;
  pointPrice: number;
  isAvailable: boolean;
  isVerified: boolean;
  subscriptionActive: boolean;
  subscriptionExpiresAt: number;
  photoDataUrl: string;
  logoDataUrl: string;
  coverDataUrl?: string;
  portfolioUrls: string[];
  photoModerationStatus?: PhotoModerationStatus;
  ratingAvg: number;
  ratingCount: number;
  updatedAt: number;
}

export interface ElectricianRating {
  id: string;
  electricianUid: string;
  raterUid: string;
  raterName: string;
  stars: number;
  comment: string;
  createdAt: number;
}

export interface CompanyInventoryItem {
  id: string;
  ownerUid: string;
  companyName: string;
  name: string;
  category: string;
  priceIqd: number;
  quantity: number;
  unit: string;
  governorate: string;
  phone: string;
  publicContactConsent: boolean;
  description: string;
  photoDataUrl: string;
  isPublished: boolean;
  publishedListingId?: string;
  updatedAt: number;
}

export interface MarketListing {
  id: string;
  ownerUid: string;
  companyName: string;
  inventoryItemId?: string;
  title: string;
  category: string;
  priceIqd: number;
  quantity: number;
  unit: string;
  governorate: string;
  phone: string;
  description: string;
  photoDataUrl: string;
  photoModerationStatus?: PhotoModerationStatus;
  active: boolean;
  subscriptionActive: boolean;
  subscriptionExpiresAt: number;
  updatedAt: number;
}

export const SERVICE_REQUEST_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export interface ServiceRequest {
  id: string;
  fromUid: string;
  fromName: string;
  fromPhone: string;
  targetType: 'electrician' | 'company' | 'open';
  targetUid?: string;
  targetName?: string;
  governorate: string;
  title: string;
  details: string;
  status: 'open' | 'seen' | 'done';
  createdAt: number;
  expiresAt?: number;
}

export function isServiceRequestExpired(
  req: Pick<ServiceRequest, 'createdAt' | 'expiresAt'>,
  now = Date.now()
): boolean {
  const deadline =
    typeof req.expiresAt === 'number' && req.expiresAt > 0
      ? req.expiresAt
      : (Number(req.createdAt) || 0) + SERVICE_REQUEST_TTL_MS;
  return now >= deadline;
}

export function getServiceRequestDaysLeft(
  req: Pick<ServiceRequest, 'createdAt' | 'expiresAt'>,
  now = Date.now()
): number {
  const deadline =
    typeof req.expiresAt === 'number' && req.expiresAt > 0
      ? req.expiresAt
      : (Number(req.createdAt) || 0) + SERVICE_REQUEST_TTL_MS;
  const diff = deadline - now;
  if (diff <= 0) return 0;
  return Math.max(1, Math.ceil(diff / 86400000));
}

export interface FaultSubmission {
  id: string;
  titleAr: string;
  categoryAr: string;
  symptomsAr: string;
  causesAr: string;
  solutionAr: string;
  safetyNoteAr: string;
  submittedByUid: string;
  submittedByName: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt: number;
}

export interface ContentReport {
  id: string;
  targetType: 'market_listing' | 'fault' | 'electrician';
  targetId: string;
  targetTitle: string;
  reason: string;
  details: string;
  reporterUid: string;
  reporterName: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: number;
}

export type PaymentProviderId = 'manual_superkey_qr' | 'qicard_api';

export type SubscriptionOrderStatus =
  | 'awaiting_payment'
  | 'pending_review'
  | 'correction_needed'
  | 'approved'
  | 'rejected';

export interface SubscriptionPlanConfig {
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

export interface SubscriptionOrder {
  id: string;
  orderNumber: string;
  uid: string;
  email: string;
  displayName: string;
  role: 'electrician' | 'company';
  planId: string;
  planNameAr: string;
  amountIqd: number;
  durationDays: number;
  provider: PaymentProviderId;
  status: SubscriptionOrderStatus;
  transactionRef?: string;
  hasReceipt: boolean;
  rejectionReason?: string;
  correctionNote?: string;
  submittedAt?: number;
  reviewedAt?: number;
  reviewedByUid?: string;
  reviewedByEmail?: string;
  activatedStartAt?: number;
  activatedEndAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface SubscriptionAuditLogItem {
  id: string;
  orderId?: string;
  orderNumber?: string;
  targetUid?: string;
  action: string;
  actorUid: string;
  actorEmail: string;
  note?: string;
  createdAt: number;
}

export interface SubscriptionRecord {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  planId: string;
  planNameAr?: string;
  status: 'none' | 'trial' | 'active' | 'expired' | 'pending_review';
  startedAt: number;
  expiresAt: number;
  trialUsed: boolean;
  provider: PaymentProviderId | 'manual' | 'trial';
  lastOrderId?: string;
  lastOrderNumber?: string;
  lastTransactionId?: string;
  updatedAt: number;
}

export function isSubscriptionValid(record?: {
  subscriptionActive?: boolean;
  subscriptionExpiresAt?: number;
  status?: string;
  expiresAt?: number;
} | null): boolean {
  if (!record) return false;
  const now = Date.now();
  if (typeof record.expiresAt === 'number' && typeof record.status === 'string') {
    return (record.status === 'active' || record.status === 'trial') && record.expiresAt > now;
  }
  return Boolean(record.subscriptionActive) && (record.subscriptionExpiresAt ?? 0) > now;
}

export function createFreeOwnerSubscription(
  uid: string,
  email: string,
  displayName: string,
  role: UserRole
): SubscriptionRecord {
  const now = Date.now();
  return {
    uid,
    email,
    displayName: displayName || 'المشرف',
    role,
    planId: role === 'company' ? 'company_monthly' : 'electrician_pro',
    status: 'active',
    startedAt: now,
    expiresAt: now + 3650 * 86400000,
    trialUsed: false,
    provider: 'manual',
    updatedAt: now,
  };
}

export function sanitizeIraqPhoneForWa(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('964')) return digits;
  if (digits.startsWith('0')) return `964${digits.slice(1)}`;
  return `964${digits}`;
}
