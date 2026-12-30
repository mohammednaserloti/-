export type LinkStatus = 'pending' | 'linked' | 'disconnected' | 'rejected';

export type SharedItemType =
  | 'work'
  | 'photo'
  | 'materials'
  | 'invoice'
  | 'warranty'
  | 'plan';

export const SHARED_ITEM_TYPE_LABELS_AR: Record<SharedItemType, string> = {
  work: 'عمل منفّذ',
  photo: 'صورة أسلاك',
  materials: 'قائمة مواد',
  invoice: 'فاتورة',
  warranty: 'ضمان',
  plan: 'مخطط',
};

export interface ClientHomeLink {
  id: string;
  electricianUid: string;
  electricianName: string;
  electricianPhoto?: string;
  electricianPhone?: string;
  governorate?: string;
  clientKey: string;
  clientName: string;
  homeownerUid: string | null;
  homeownerName?: string;
  status: LinkStatus;
  createdAt: number;
  expiresAt: number;
  linkedAt?: number | null;
  disconnectedAt?: number | null;
  disconnectedBy?: string | null;
  rcdIntervalMonths?: number;
  rcdNextDueAt?: number | null;
  rcdLastTestedAt?: number | null;
  updatedAt: number;
}

export interface SharedItemSnapshot {
  id: string;
  linkId: string;
  electricianUid: string;
  homeownerUid: string;
  itemType: SharedItemType;
  title: string;
  summary: string;
  date?: string;
  imageDataUrl?: string;
  lines?: Array<{ name: string; qty: number; unit: string }>;
  warrantyMonths?: number;
  warrantyUntil?: string;
  includePriceOrDebt: boolean;
  amountIqd?: number;
  paidAmountIqd?: number;
  remainingAmountIqd?: number;
  hiddenByHomeowner?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface HomeownerPrivateNote {
  id: string;
  linkId: string;
  homeownerUid: string;
  text: string;
  createdAt: number;
  updatedAt: number;
}

export interface MarketAiAdvice {
  advice: string;
  specsSummary: string;
  safetyTip: string;
  searchKeywords: string[];
  suggestedCategories: string[];
}
