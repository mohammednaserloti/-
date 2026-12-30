import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_SUBSCRIPTION_PRICING,
  isAlwaysFreeOwnerEmail,
  isServiceRequestExpired,
  SERVICE_REQUEST_TTL_MS,
  type CompanyInventoryItem,
  type ContentReport,
  type ElectricianProfile,
  type ElectricianRating,
  type FaultSubmission,
  type MarketListing,
  type PhotoModerationStatus,
  type ServiceRequest,
  type SubscriptionPricingConfig,
} from '../types/roles';

const LOCAL_COMPANY_INV_KEY = 'electrician_company_inventory_v1';

export function loadLocalCompanyInventory(): CompanyInventoryItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_COMPANY_INV_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCompanyInventory(items: CompanyInventoryItem[]): void {
  try {
    localStorage.setItem(LOCAL_COMPANY_INV_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // ignore quota errors
  }
}

/* ================= ELECTRICIAN PROFILES ================= */

export async function listElectricianProfiles(maxItems = 80): Promise<ElectricianProfile[]> {
  try {
    const q = query(
      collection(db, 'electrician_profiles'),
      orderBy('updatedAt', 'desc'),
      limit(Math.min(100, maxItems))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as ElectricianProfile), uid: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'electrician_profiles');
  }
}

export async function upsertElectricianProfile(profile: ElectricianProfile): Promise<void> {
  const user = auth.currentUser;
  if (!user || user.uid !== profile.uid) {
    throw new Error('يجب تسجيل الدخول لتعديل ملف الكهربائي');
  }
  const hasAnyPhoto = Boolean(
    profile.photoDataUrl ||
      profile.logoDataUrl ||
      profile.coverDataUrl ||
      (profile.portfolioUrls && profile.portfolioUrls.length > 0)
  );
  const isAdminUser = isAlwaysFreeOwnerEmail(user.email);
  const nextModeration: PhotoModerationStatus = !hasAnyPhoto
    ? 'none'
    : isAdminUser
    ? 'approved'
    : profile.photoModerationStatus === 'approved'
    ? 'approved'
    : 'pending';
  try {
    await setDoc(
      doc(db, 'electrician_profiles', profile.uid),
      {
        uid: profile.uid,
        displayName: profile.displayName.trim().slice(0, 80) || 'كهربائي',
        phone: profile.publicContactConsent ? profile.phone.trim().slice(0, 32) : '',
        publicContactConsent: Boolean(profile.publicContactConsent),
        governorate: (profile.governorate || 'بغداد').trim().slice(0, 40),
        bio: (profile.bio || '').trim().slice(0, 400),
        pointPrice: Math.max(0, Math.min(5000000, Number(profile.pointPrice) || 0)),
        isAvailable: Boolean(profile.isAvailable),
        isVerified: Boolean(profile.isVerified),
        subscriptionActive: Boolean(profile.subscriptionActive),
        subscriptionExpiresAt: Number(profile.subscriptionExpiresAt) || 0,
        photoDataUrl: (profile.photoDataUrl || '').slice(0, 260000),
        logoDataUrl: (profile.logoDataUrl || '').slice(0, 220000),
        coverDataUrl: (profile.coverDataUrl || '').slice(0, 220000),
        portfolioUrls: (profile.portfolioUrls || []).slice(0, 6).map((u) => u.slice(0, 220000)),
        photoModerationStatus: nextModeration,
        ratingAvg: Number(profile.ratingAvg) || 0,
        ratingCount: Number(profile.ratingCount) || 0,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `electrician_profiles/${profile.uid}`);
  }
}

export async function adminUpdateElectricianFlags(
  uid: string,
  updates: Partial<
    Pick<
      ElectricianProfile,
      'isVerified' | 'subscriptionActive' | 'subscriptionExpiresAt' | 'photoModerationStatus'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'electrician_profiles', uid), {
      ...updates,
      updatedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `electrician_profiles/${uid}`);
  }
}

export async function listElectricianRatings(electricianUid: string): Promise<ElectricianRating[]> {
  try {
    const q = query(
      collection(db, 'electrician_ratings'),
      where('electricianUid', '==', electricianUid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as ElectricianRating), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'electrician_ratings');
  }
}

export async function submitElectricianRating(
  electricianUid: string,
  stars: number,
  comment: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('سجّل دخولك أولاً لتقييم الكهربائي');
  const clampedStars = Math.max(1, Math.min(5, Math.round(stars)));
  const ratingId = `${electricianUid}_${user.uid}`;
  try {
    await setDoc(doc(db, 'electrician_ratings', ratingId), {
      id: ratingId,
      electricianUid,
      raterUid: user.uid,
      raterName: (user.displayName || 'صاحب منزل').trim().slice(0, 80),
      stars: clampedStars,
      comment: comment.trim().slice(0, 280),
      createdAt: Date.now(),
    });

    // Recompute summary average safely
    const ratings = await listElectricianRatings(electricianUid);
    const count = ratings.length;
    const avg = count > 0 ? Number((ratings.reduce((s, r) => s + r.stars, 0) / count).toFixed(1)) : 0;
    await updateDoc(doc(db, 'electrician_profiles', electricianUid), {
      ratingAvg: avg,
      ratingCount: count,
      updatedAt: Date.now(),
    }).catch(() => undefined);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `electrician_ratings/${ratingId}`);
  }
}

/* ================= MARKETPLACE LISTINGS ================= */

export async function listMarketListings(maxItems = 100): Promise<MarketListing[]> {
  try {
    const q = query(
      collection(db, 'market_listings'),
      where('active', '==', true),
      limit(Math.min(100, maxItems))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as MarketListing), id: d.id }))
      .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'market_listings');
  }
}

export async function listMyMarketListings(ownerUid: string): Promise<MarketListing[]> {
  try {
    const q = query(
      collection(db, 'market_listings'),
      where('ownerUid', '==', ownerUid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as MarketListing), id: d.id }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'market_listings');
  }
}

export async function saveMarketListing(listing: MarketListing): Promise<void> {
  const user = auth.currentUser;
  if (!user || user.uid !== listing.ownerUid) {
    throw new Error('غير مصرح بنشر هذا الإعلان');
  }
  const hasPhoto = Boolean(listing.photoDataUrl);
  const isAdminUser = isAlwaysFreeOwnerEmail(user.email);
  const nextModeration: PhotoModerationStatus = !hasPhoto
    ? 'none'
    : isAdminUser
    ? 'approved'
    : listing.photoModerationStatus === 'approved'
    ? 'approved'
    : 'pending';
  try {
    await setDoc(doc(db, 'market_listings', listing.id), {
      ...listing,
      title: listing.title.trim().slice(0, 120),
      companyName: listing.companyName.trim().slice(0, 100),
      category: listing.category.trim().slice(0, 60),
      unit: listing.unit.trim().slice(0, 30),
      governorate: listing.governorate.trim().slice(0, 40),
      phone: listing.phone.trim().slice(0, 32),
      description: listing.description.trim().slice(0, 500),
      photoDataUrl: (listing.photoDataUrl || '').slice(0, 260000),
      photoModerationStatus: nextModeration,
      priceIqd: Math.max(0, Math.min(999999999, Number(listing.priceIqd) || 0)),
      quantity: Math.max(0, Math.min(999999, Number(listing.quantity) || 0)),
      updatedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `market_listings/${listing.id}`);
  }
}

export async function listAllMarketListingsForAdmin(): Promise<MarketListing[]> {
  try {
    const q = query(
      collection(db, 'market_listings'),
      orderBy('updatedAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as MarketListing), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'market_listings');
  }
}

export async function adminUpdateMarketPhotoStatus(
  id: string,
  photoModerationStatus: PhotoModerationStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'market_listings', id), {
      photoModerationStatus,
      updatedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `market_listings/${id}`);
  }
}

export async function deleteMarketListing(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'market_listings', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `market_listings/${id}`);
  }
}

export async function toggleMarketListingActive(id: string, active: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'market_listings', id), { active, updatedAt: Date.now() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `market_listings/${id}`);
  }
}

/* ================= SERVICE REQUESTS (HOMEOWNER -> ELECTRICIAN / COMPANY) ================= */

function filterAndPurgeExpiredRequests(items: ServiceRequest[]): ServiceRequest[] {
  const now = Date.now();
  const active: ServiceRequest[] = [];
  const expired: ServiceRequest[] = [];
  for (const item of items) {
    if (isServiceRequestExpired(item, now)) expired.push(item);
    else active.push(item);
  }
  // Best-effort cleanup of expired requests on explicit fetch (never inside onSnapshot)
  if (auth.currentUser && expired.length > 0) {
    for (const oldReq of expired.slice(0, 15)) {
      void deleteDoc(doc(db, 'service_requests', oldReq.id)).catch(() => undefined);
    }
  }
  return active;
}

export async function createServiceRequest(req: ServiceRequest): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('سجّل دخولك أولاً لإرسال الطلب');
  const now = Date.now();
  try {
    await setDoc(doc(db, 'service_requests', req.id), {
      ...req,
      fromUid: user.uid,
      fromName: req.fromName.trim().slice(0, 80),
      fromPhone: req.fromPhone.trim().slice(0, 32),
      governorate: req.governorate.trim().slice(0, 40),
      title: req.title.trim().slice(0, 120),
      details: req.details.trim().slice(0, 600),
      status: 'open',
      createdAt: now,
      expiresAt: now + SERVICE_REQUEST_TTL_MS,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `service_requests/${req.id}`);
  }
}

export async function listIncomingServiceRequests(targetUid: string): Promise<ServiceRequest[]> {
  try {
    const q = query(
      collection(db, 'service_requests'),
      where('targetUid', '==', targetUid),
      limit(60)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ ...(d.data() as ServiceRequest), id: d.id }))
      .sort((a, b) => b.createdAt - a.createdAt);
    return filterAndPurgeExpiredRequests(items);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'service_requests');
  }
}

export async function listOpenServiceRequests(): Promise<ServiceRequest[]> {
  try {
    const q = query(
      collection(db, 'service_requests'),
      where('targetType', '==', 'open'),
      limit(50)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ ...(d.data() as ServiceRequest), id: d.id }))
      .sort((a, b) => b.createdAt - a.createdAt);
    return filterAndPurgeExpiredRequests(items);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'service_requests');
  }
}

export async function listMyServiceRequests(fromUid: string): Promise<ServiceRequest[]> {
  try {
    const q = query(
      collection(db, 'service_requests'),
      where('fromUid', '==', fromUid),
      limit(40)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ ...(d.data() as ServiceRequest), id: d.id }))
      .sort((a, b) => b.createdAt - a.createdAt);
    return filterAndPurgeExpiredRequests(items);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'service_requests');
  }
}

export async function deleteServiceRequest(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'service_requests', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `service_requests/${id}`);
  }
}

export async function updateServiceRequestStatus(
  id: string,
  status: 'open' | 'seen' | 'done'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'service_requests', id), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `service_requests/${id}`);
  }
}

export function subscribeServiceRequestAlerts(
  role: 'electrician' | 'company',
  uid: string,
  onItems: (items: ServiceRequest[]) => void
): () => void {
  const q =
    role === 'company'
      ? query(collection(db, 'service_requests'), where('targetUid', '==', uid), limit(15))
      : query(collection(db, 'service_requests'), where('targetType', '==', 'open'), limit(15));
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const items = snap.docs
        .map((d) => ({ ...(d.data() as ServiceRequest), id: d.id }))
        .filter((it) => !isServiceRequestExpired(it, now))
        .sort((a, b) => b.createdAt - a.createdAt);
      onItems(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'service_requests');
      } catch {
        // non-fatal background listener
      }
    }
  );
}

/* ================= FAULT SUBMISSIONS & MODERATION ================= */

export async function submitFaultForApproval(sub: FaultSubmission): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('سجّل دخولك أولاً لإرسال العطل للمراجعة');
  try {
    await setDoc(doc(db, 'fault_submissions', sub.id), {
      ...sub,
      submittedByUid: user.uid,
      submittedByName: (sub.submittedByName || user.displayName || 'كهربائي').trim().slice(0, 80),
      titleAr: sub.titleAr.trim().slice(0, 140),
      categoryAr: sub.categoryAr.trim().slice(0, 60),
      symptomsAr: sub.symptomsAr.trim().slice(0, 500),
      causesAr: sub.causesAr.trim().slice(0, 500),
      solutionAr: sub.solutionAr.trim().slice(0, 800),
      safetyNoteAr: sub.safetyNoteAr.trim().slice(0, 300),
      status: 'pending',
      createdAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `fault_submissions/${sub.id}`);
  }
}

export async function listApprovedFaultSubmissions(): Promise<FaultSubmission[]> {
  try {
    const q = query(
      collection(db, 'fault_submissions'),
      where('status', '==', 'approved'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as FaultSubmission), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'fault_submissions');
  }
}

export async function listAllFaultSubmissionsForAdmin(): Promise<FaultSubmission[]> {
  try {
    const q = query(
      collection(db, 'fault_submissions'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as FaultSubmission), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'fault_submissions');
  }
}

export async function updateFaultSubmissionStatus(
  id: string,
  status: 'approved' | 'rejected',
  adminNote = ''
): Promise<void> {
  try {
    await updateDoc(doc(db, 'fault_submissions', id), {
      status,
      adminNote: adminNote.trim().slice(0, 200),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `fault_submissions/${id}`);
  }
}

/* ================= CONTENT REPORTS ================= */

export async function submitContentReport(report: ContentReport): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('سجّل دخولك أولاً لإرسال البلاغ');
  try {
    await setDoc(doc(db, 'content_reports', report.id), {
      ...report,
      reporterUid: user.uid,
      reporterName: (user.displayName || 'مستخدم').trim().slice(0, 80),
      targetTitle: report.targetTitle.trim().slice(0, 120),
      reason: report.reason.trim().slice(0, 100),
      details: report.details.trim().slice(0, 400),
      status: 'open',
      createdAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `content_reports/${report.id}`);
  }
}

export async function listContentReportsForAdmin(): Promise<ContentReport[]> {
  try {
    const q = query(
      collection(db, 'content_reports'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as ContentReport), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'content_reports');
  }
}

export async function updateContentReportStatus(
  id: string,
  status: 'resolved' | 'dismissed'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'content_reports', id), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `content_reports/${id}`);
  }
}

/* ================= SUBSCRIPTION PRICING CONFIG ================= */

export async function getSubscriptionPricingConfig(): Promise<SubscriptionPricingConfig> {
  try {
    const snap = await getDoc(doc(db, 'app_config', 'subscription'));
    if (!snap.exists()) return DEFAULT_SUBSCRIPTION_PRICING;
    const data = snap.data() as Partial<SubscriptionPricingConfig>;
    return {
      electrician_pro:
        typeof data.electrician_pro === 'number' && data.electrician_pro >= 0
          ? Math.round(data.electrician_pro)
          : DEFAULT_SUBSCRIPTION_PRICING.electrician_pro,
      company_monthly:
        typeof data.company_monthly === 'number' && data.company_monthly >= 0
          ? Math.round(data.company_monthly)
          : DEFAULT_SUBSCRIPTION_PRICING.company_monthly,
      updatedAt: Number(data.updatedAt) || 0,
    };
  } catch {
    return DEFAULT_SUBSCRIPTION_PRICING;
  }
}

export async function adminSaveSubscriptionPricingConfig(cfg: {
  electrician_pro: number;
  company_monthly: number;
}): Promise<SubscriptionPricingConfig> {
  const clean: SubscriptionPricingConfig = {
    electrician_pro: Math.max(0, Math.min(10000000, Math.round(Number(cfg.electrician_pro) || 0))),
    company_monthly: Math.max(0, Math.min(10000000, Math.round(Number(cfg.company_monthly) || 0))),
    updatedAt: Date.now(),
  };
  await setDoc(doc(db, 'app_config', 'subscription'), clean, { merge: true });
  return clean;
}

/* ================= CHALLENGE LEADERBOARD ================= */

export interface ChallengeLeaderboardEntry {
  uid: string;
  displayName: string;
  governorate: string;
  points: number;
  monthlyPoints?: number;
  monthKey?: string;
  completedStages: number;
  completedMissions?: number;
  bestTimeRemainingSec: number;
  rewardEligible?: boolean;
  updatedAt: number;
}

export function getCurrentChallengeMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export async function listChallengeLeaderboard(
  maxItems = 50,
  mode: 'monthly' | 'all' = 'monthly'
): Promise<ChallengeLeaderboardEntry[]> {
  const curMonth = getCurrentChallengeMonthKey();
  try {
    const q = query(
      collection(db, 'challenge_leaderboard'),
      orderBy('points', 'desc'),
      limit(Math.min(100, maxItems))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as ChallengeLeaderboardEntry), uid: d.id }))
      .sort((a, b) => {
        if (mode === 'monthly') {
          const aMP = a.monthKey === curMonth ? (a.monthlyPoints ?? a.points ?? 0) : 0;
          const bMP = b.monthKey === curMonth ? (b.monthlyPoints ?? b.points ?? 0) : 0;
          if (bMP !== aMP) return bMP - aMP;
        }
        if (b.points !== a.points) return b.points - a.points;
        if (b.completedStages !== a.completedStages) return b.completedStages - a.completedStages;
        return (b.bestTimeRemainingSec || 0) - (a.bestTimeRemainingSec || 0);
      });
  } catch {
    return [];
  }
}

export async function upsertMyChallengeScore(entry: {
  points: number;
  monthlyPoints?: number;
  monthKey?: string;
  completedStages: number;
  completedMissions?: number;
  bestTimeRemainingSec: number;
  rewardEligible?: boolean;
  governorate?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const curMonth = entry.monthKey || getCurrentChallengeMonthKey();
  try {
    const docRef = doc(db, 'challenge_leaderboard', user.uid);
    const existingSnap = await getDoc(docRef);
    const prev = existingSnap.exists()
      ? (existingSnap.data() as Partial<ChallengeLeaderboardEntry>)
      : null;
    const nextPoints = Math.max(prev?.points || 0, Math.round(entry.points));
    const prevMonthlySameMonth = prev?.monthKey === curMonth ? (prev?.monthlyPoints || 0) : 0;
    const nextMonthly = Math.max(prevMonthlySameMonth, Math.round(entry.monthlyPoints ?? entry.points));
    const nextStages = Math.max(prev?.completedStages || 0, Math.round(entry.completedStages));
    const nextMissions = Math.max(prev?.completedMissions || 0, Math.round(entry.completedMissions || 0));
    const nextTime = Math.max(
      prev?.bestTimeRemainingSec || 0,
      Math.round(entry.bestTimeRemainingSec)
    );
    await setDoc(docRef, {
      uid: user.uid,
      displayName: (user.displayName || user.email?.split('@')[0] || 'كهربائي').trim().slice(0, 80),
      governorate: (entry.governorate || prev?.governorate || 'بغداد').trim().slice(0, 40),
      points: nextPoints,
      monthlyPoints: nextMonthly,
      monthKey: curMonth,
      completedStages: nextStages,
      completedMissions: nextMissions,
      bestTimeRemainingSec: nextTime,
      rewardEligible: Boolean(entry.rewardEligible || prev?.rewardEligible),
      updatedAt: Date.now(),
    });
  } catch {
    // non-fatal offline fallback
  }
}

export interface SupportMessageItem {
  id: string;
  senderUid: string;
  senderName: string;
  senderEmail?: string;
  senderPhone?: string;
  subject: string;
  message: string;
  status: 'open' | 'read';
  createdAt: number;
}

export async function submitSupportMessage(input: {
  subject: string;
  message: string;
  senderName?: string;
  senderPhone?: string;
}): Promise<SupportMessageItem> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يرجى تسجيل الدخول أولاً لإرسال رسالة داخل التطبيق.');
  }
  const cleanSubject = input.subject.trim().slice(0, 100) || 'رسالة تواصل';
  const cleanMessage = input.message.trim().slice(0, 1000);
  if (cleanMessage.length < 3) {
    throw new Error('اكتب نص الرسالة (3 أحرف على الأقل).');
  }
  const id = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docData: SupportMessageItem = {
    id,
    senderUid: user.uid,
    senderName: (input.senderName || user.displayName || user.email?.split('@')[0] || 'مستخدم')
      .trim()
      .slice(0, 80),
    senderEmail: (user.email || '').trim().slice(0, 160),
    senderPhone: (input.senderPhone || '').trim().slice(0, 32),
    subject: cleanSubject,
    message: cleanMessage,
    status: 'open',
    createdAt: Date.now(),
  };
  const path = `support_messages/${id}`;
  try {
    await setDoc(doc(db, 'support_messages', id), docData);
    return docData;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listSupportMessagesForAdmin(maxItems = 80): Promise<SupportMessageItem[]> {
  const path = 'support_messages';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(Math.min(100, maxItems))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as SupportMessageItem), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function markSupportMessageRead(id: string, status: 'open' | 'read'): Promise<void> {
  const path = `support_messages/${id}`;
  try {
    await updateDoc(doc(db, 'support_messages', id), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSupportMessage(id: string): Promise<void> {
  const path = `support_messages/${id}`;
  try {
    await deleteDoc(doc(db, 'support_messages', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

