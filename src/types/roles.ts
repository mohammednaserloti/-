export type UserRole = 'electrician' | 'company' | 'homeowner';

export const ADMIN_EMAIL = 'mohammednaserloti.1@gmail.com';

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
  portfolioUrls: string[];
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
  active: boolean;
  subscriptionActive: boolean;
  subscriptionExpiresAt: number;
  updatedAt: number;
}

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

export interface SubscriptionRecord {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  planId: 'electrician_trial' | 'electrician_pro' | 'company_monthly';
  status: 'none' | 'trial' | 'active' | 'expired' | 'pending_review';
  startedAt: number;
  expiresAt: number;
  trialUsed: boolean;
  provider: 'qicard' | 'manual' | 'trial';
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

export function sanitizeIraqPhoneForWa(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('964')) return digits;
  if (digits.startsWith('0')) return `964${digits.slice(1)}`;
  return `964${digits}`;
}
