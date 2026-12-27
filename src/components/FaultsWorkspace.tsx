import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Edit3,
  Flag,
  FolderKanban,
  HelpCircle,
  Loader2,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  BUILTIN_FAULTS,
  DIAGNOSTIC_NODES,
  DIAGNOSTIC_STARTS,
} from '../data/faultsCatalog';
import type {
  ElectricalFaultItem,
  FaultCategoryId,
  FaultSeverity,
  FaultUsageMap,
} from '../types/faults';
import {
  FAULT_CATEGORIES,
  FAULT_CATEGORY_MAP,
  faultNeedsHazardBanner,
  HAZARD_BANNER_TEXT,
  SEVERITY_META,
} from '../types/faults';
import type { FieldNote } from '../types/notes';
import { APP_OFFICIAL_FOOTER } from '../types/notes';
import {
  compressWorkshopImage,
  formatFaultShareText,
  shareTextViaWhatsAppOrSystem,
} from '../utils/notesFaultsStore';
import { buildApiUrl } from '../utils/apiUrl';
import type { SavedProjectMeta } from '../utils/projectStore';
import { auth } from '../firebase';
import { submitFaultForApproval } from '../services/firestoreMarketplace';
import type { UserRole } from '../types/roles';
import { ReportModal } from './ReportModal';

interface FaultsWorkspaceProps {
  customFaults: ElectricalFaultItem[];
  usageMap: FaultUsageMap;
  savedProjects: SavedProjectMeta[];
  seedFromNote: FieldNote | null;
  onClearSeedFromNote: () => void;
  onSaveCustomFault: (fault: ElectricalFaultItem) => void;
  onDeleteCustomFault: (fault: ElectricalFaultItem) => void;
  onLogOccurrence: (faultId: string) => void;
  onImportCustomFaults: (list: ElectricalFaultItem[]) => void;
  trashCount?: number;
  onOpenTrash?: () => void;
  userRole?: UserRole;
}

interface FaultFormState {
  id?: string;
  name: string;
  category: FaultCategoryId;
  severity: FaultSeverity;
  symptoms: string;
  causesText: string;
  inspectionStepsText: string;
  treatmentText: string;
  toolsText: string;
  estimatedTime: string;
  preventionTip: string;
  beforeImageUrl?: string;
  afterImageUrl?: string;
  projectName: string;
  location: string;
}

const EMPTY_FORM: FaultFormState = {
  name: '',
  category: 'breakers_panel',
  severity: 'medium',
  symptoms: '',
  causesText: '',
  inspectionStepsText: '',
  treatmentText: '',
  toolsText: '',
  estimatedTime: '20–40 دقيقة',
  preventionTip: '',
  projectName: '',
  location: '',
};

const ARABIC_SEARCH_STOPWORDS = new Set([
  'شنو',
  'شلون',
  'ليش',
  'سبب',
  'اسباب',
  'اكو',
  'عندي',
  'من',
  'في',
  'على',
  'عن',
  'هذا',
  'هذه',
  'هيج',
  'لو',
  'بس',
  'ما',
  'مو',
  'اذا',
  'شسوي',
  'كيف',
  'اي',
  'او',
  'يا',
  'هل',
  'صار',
  'جاي',
  'قاعد',
  'كل',
  'شوي',
  'الي',
  'اللي',
  'بيه',
  'بيها',
  'عطل',
]);

const FAULT_SYNONYM_GROUPS: string[][] = [
  ['قاطع', 'جوزه', 'جوزات', 'سيركت', 'بريكر', 'رئيسي', 'فرعي', 'rcd', 'elcb', 'mcb'],
  ['تنزل', 'ينزل', 'نزول', 'يطق', 'تطق', 'يفصل', 'تفصل', 'فصل', 'يطفي', 'تطفي', 'يقطع', 'تقطع', 'يكطع', 'يضرب', 'يوكع', 'توكع', 'يقع', 'تقع'],
  ['شورت', 'قصر', 'تماس', 'شراره', 'حرق', 'ذوب', 'تذوب', 'يذوب', 'سخن', 'يسخن', 'تسخن', 'حراره', 'دخان', 'ريحه'],
  ['بلك', 'بريزه', 'بريزة', 'فيشه', 'سوكيت', 'مأخذ', 'نقطه', 'كهرباء'],
  ['لمبه', 'لمبات', 'مصباح', 'اضاءه', 'اناره', 'لايت', 'led', 'تومض', 'ترمش', 'تضعف', 'تقوى', 'تنحرق'],
  ['سبلت', 'مكيف', 'تبريد', 'كومبريسر', 'ضاغط', 'يبرد'],
  ['محرك', 'ماطور', 'ماتور', 'مضخه', 'دينمو', 'مروحه', 'بنكه', 'تدور', 'تسحب'],
  ['كونتكتر', 'كونتاكتور', 'ريليه', 'تشنج', 'اوفرلود', 'تحويل', 'ats', 'يطن', 'يمسك'],
  ['وطنيه', 'مولده', 'مولد', 'سحب', 'امبير', 'حمل'],
  ['انفرتر', 'عاكس', 'شمسي', 'شمسيه', 'الواح', 'لوح', 'بطاريه', 'بطاريات', 'سولار', 'تفرغ'],
  ['نتله', 'ضربه', 'صعقه', 'تكهرب', 'تاريض', 'ارضي', 'ايرث', 'تسريب', 'معدن'],
  ['كاميرا', 'كاميرات', 'cctv', 'انترنت', 'راوتر', 'وايفاي', 'شبكه'],
  ['بنل', 'لوحه', 'بورد', 'توزيع', 'مجمع'],
];

function normalizeArabicText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/گ/g, 'ك')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripLeadingAl(word: string): string {
  if (word.length > 3 && word.startsWith('ال')) {
    return word.slice(2);
  }
  return word;
}

function expandSearchToken(token: string): string[] {
  const base = stripLeadingAl(token);
  const forms = new Set<string>([token, base]);
  for (const group of FAULT_SYNONYM_GROUPS) {
    const normalizedGroup = group.map(normalizeArabicText);
    if (normalizedGroup.some((g) => g === token || g === base || (base.length >= 3 && g.includes(base)))) {
      normalizedGroup.forEach((g) => forms.add(g));
    }
  }
  return Array.from(forms).filter((t) => t.length >= 2);
}

export const FaultsWorkspace: React.FC<FaultsWorkspaceProps> = ({
  customFaults,
  usageMap,
  savedProjects,
  seedFromNote,
  onClearSeedFromNote,
  onSaveCustomFault,
  onDeleteCustomFault,
  onLogOccurrence,
  onImportCustomFaults,
  trashCount = 0,
  onOpenTrash,
  userRole,
}) => {
  const canEditFaults = !userRole || userRole === 'electrician';
  const [reportTargetFault, setReportTargetFault] = useState<ElectricalFaultItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<FaultCategoryId | 'all'>('all');
  const [sortByMostUsed, setSortByMostUsed] = useState(false);
  const [expandedFaultId, setExpandedFaultId] = useState<string | null>(null);

  // Diagnostic Wizard state
  const [showWizard, setShowWizard] = useState(false);
  const [wizardNodeId, setWizardNodeId] = useState<string | null>(null);
  const [wizardHistory, setWizardHistory] = useState<string[]>([]);
  const [wizardResultIds, setWizardResultIds] = useState<string[] | null>(null);

  // Add / Edit Custom Fault Modal state
  const [showEditor, setShowEditor] = useState(false);
  const [form, setForm] = useState<FaultFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const beforeInputRef = useRef<HTMLInputElement>(null);
  const afterInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  // Confirm delete modal
  const [confirmDeleteFault, setConfirmDeleteFault] = useState<ElectricalFaultItem | null>(null);

  // Zoom image modal
  const [zoomImg, setZoomImg] = useState<{ src: string; label: string } | null>(null);

  // Toast feedback
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => setFeedbackMsg((cur) => (cur === msg ? null : cur)), 2500);
  };

  // Ask AI about an electrical fault
  const [aiFaultLoading, setAiFaultLoading] = useState(false);
  const [aiFaultError, setAiFaultError] = useState<{
    message: string;
    code?: string;
    retryable?: boolean;
  } | null>(null);
  const [aiFaultResult, setAiFaultResult] = useState<ElectricalFaultItem | null>(null);
  const [lastAiQuery, setLastAiQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiTimedOutRef = useRef(false);

  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort();
    };
  }, []);

  const handleCancelAiFault = () => {
    aiTimedOutRef.current = false;
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    setAiFaultLoading(false);
  };

  const handleAskAiFault = async (customQuery?: string) => {
    const q = (customQuery ?? searchQuery).trim();
    if (q.length < 3) {
      setAiFaultError(null);
      showToast('اكتب وصف العطل بخانة البحث أولاً (مثلاً: القاطع يطق من يشغل السبلت)');
      searchInputRef.current?.focus();
      return;
    }
    setLastAiQuery(q);
    if (!navigator.onLine) {
      setAiFaultError({
        message: 'ماكو إنترنت هسه — تكدر تبحث بالدليل المحلي بدون نت، أو عيد المحاولة من يرجع النت.',
        code: 'OFFLINE',
        retryable: true,
      });
      return;
    }

    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    aiTimedOutRef.current = false;
    const timeoutId = window.setTimeout(() => {
      aiTimedOutRef.current = true;
      controller.abort();
    }, 35_000);

    setAiFaultLoading(true);
    setAiFaultError(null);
    setAiFaultResult(null);
    try {
      const res = await fetch(buildApiUrl('/api/fault-ask'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q }),
        signal: controller.signal,
      });
      const contentType = res.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');
      const data = isJson
        ? ((await res.json().catch(() => ({}))) as Partial<ElectricalFaultItem> & {
            hasHazard?: boolean;
            error?: string;
            code?: string;
            retryable?: boolean;
          })
        : {};

      if (!res.ok) {
        if (isJson && data.error) {
          setAiFaultError({
            message: data.error,
            code: data.code || `HTTP_${res.status}`,
            retryable: data.retryable !== false,
          });
          return;
        }
        if (res.status === 404) {
          setAiFaultError({
            message: 'مسار خدمة الذكاء الاصطناعي غير متوفر على الخادم الحالي (404) — تأكد من نشر الخادم أو جرّب من رابط التطبيق المباشر.',
            code: 'HTTP_404',
            retryable: true,
          });
          return;
        }
        setAiFaultError({
          message: `الخادم لم يُرجع استجابة صالحة (رمز ${res.status}) — انتظر لحظة وأعد المحاولة.`,
          code: `HTTP_${res.status}`,
          retryable: true,
        });
        return;
      }

      if (!isJson || (!data.name && !data.symptoms)) {
        setAiFaultError({
          message: 'وصل رد غير مكتمل من الخادم — اضغط إعادة المحاولة.',
          code: 'INVALID_RESPONSE',
          retryable: true,
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const safeCategory: FaultCategoryId =
        data.category && data.category in FAULT_CATEGORY_MAP
          ? (data.category as FaultCategoryId)
          : 'breakers_panel';
      const safeSeverity: FaultSeverity =
        data.severity && data.severity in SEVERITY_META
          ? (data.severity as FaultSeverity)
          : 'medium';
      const faultObj: ElectricalFaultItem = {
        id: `ai_fault_${Date.now()}`,
        name: data.name || q,
        category: safeCategory,
        severity: safeSeverity,
        hasHazardBanner: Boolean(data.hasHazard) || data.severity === 'high',
        symptoms: data.symptoms || q,
        causes: Array.isArray(data.causes) ? data.causes : [],
        inspectionSteps: Array.isArray(data.inspectionSteps) ? data.inspectionSteps : [],
        treatment: Array.isArray(data.treatment) ? data.treatment : [],
        tools: Array.isArray(data.tools) ? data.tools : [],
        estimatedTime: data.estimatedTime || '20–40 دقيقة',
        preventionTip: data.preventionTip || '',
        isCustom: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setAiFaultResult(faultObj);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (aiTimedOutRef.current) {
          setAiFaultError({
            message: 'انتهت مهلة انتظار الرد (35 ثانية) — قد يكون الاتصال بطيئاً، اضغط إعادة المحاولة.',
            code: 'TIMEOUT',
            retryable: true,
          });
        }
        return;
      }
      setAiFaultError({
        message: Capacitor.isNativePlatform()
          ? 'تعذّر الوصول لخادم الذكاء الاصطناعي — تأكد من نشر التطبيق (Publish) ومن الاتصال بالإنترنت، أو استخدم البحث في الدليل المحلي بالأسفل.'
          : 'تعذّر الاتصال بالخادم — تحقق من الإنترنت أو جرّب إعادة المحاولة.',
        code: 'NETWORK_ERROR',
        retryable: true,
      });
    } finally {
      window.clearTimeout(timeoutId);
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
      }
      setAiFaultLoading(false);
    }
  };

  // Pre-fill editor when converting from a Note
  useEffect(() => {
    if (!seedFromNote) return;
    const noteBody = [
      seedFromNote.text?.trim() ?? '',
      seedFromNote.type === 'measurement' && seedFromNote.measurement
        ? `قياس مسجّل: ${seedFromNote.measurement.pointName} = ${seedFromNote.measurement.value} ${seedFromNote.measurement.unit}`
        : '',
      seedFromNote.type === 'checklist' && seedFromNote.checklist?.length
        ? seedFromNote.checklist.map((i) => i.text).join('\n')
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    setForm({
      ...EMPTY_FORM,
      name: seedFromNote.title?.trim() || 'عطل محوّل من ملاحظة',
      severity: seedFromNote.color === 'red' ? 'high' : seedFromNote.color === 'yellow' ? 'medium' : 'low',
      symptoms: noteBody,
      beforeImageUrl: seedFromNote.imageDataUrl,
      projectName: seedFromNote.projectName ?? '',
      location: seedFromNote.location ?? '',
    });
    setFormError(null);
    setShowEditor(true);
    onClearSeedFromNote();
  }, [seedFromNote, onClearSeedFromNote]);

  const allFaults = useMemo<ElectricalFaultItem[]>(() => {
    const customs = customFaults.map((f) => ({ ...f, isCustom: true }));
    return [...customs, ...BUILTIN_FAULTS];
  }, [customFaults]);

  const faultById = useMemo(() => {
    const map = new Map<string, ElectricalFaultItem>();
    allFaults.forEach((f) => map.set(f.id, f));
    return map;
  }, [allFaults]);

  const filteredFaults = useMemo(() => {
    const normQ = normalizeArabicText(searchQuery);
    const rawTokens = normQ ? normQ.split(' ').filter((t) => t.length >= 2) : [];
    const meaningfulTokens = rawTokens.filter(
      (t) => !ARABIC_SEARCH_STOPWORDS.has(t) && !ARABIC_SEARCH_STOPWORDS.has(stripLeadingAl(t))
    );
    const activeTokens = meaningfulTokens.length > 0 ? meaningfulTokens : rawTokens;

    const scored: { fault: ElectricalFaultItem; score: number }[] = [];

    for (const f of allFaults) {
      if (activeCategory !== 'all' && f.category !== activeCategory) continue;
      if (activeTokens.length === 0) {
        scored.push({ fault: f, score: 0 });
        continue;
      }

      const normName = normalizeArabicText(f.name ?? '');
      const normCat = normalizeArabicText(FAULT_CATEGORY_MAP[f.category]?.label ?? 'عام');
      const normBody = normalizeArabicText(
        [
          f.symptoms ?? '',
          ...(Array.isArray(f.causes) ? f.causes : []),
          ...(Array.isArray(f.inspectionSteps) ? f.inspectionSteps : []),
          ...(Array.isArray(f.treatment) ? f.treatment : []),
          ...(Array.isArray(f.tools) ? f.tools : []),
          f.preventionTip ?? '',
          f.projectName ?? '',
          f.location ?? '',
        ].join(' ')
      );

      let score = 0;
      let matchedTokens = 0;

      if (normName.includes(normQ) || normBody.includes(normQ)) {
        score += 10;
      }

      for (const tok of activeTokens) {
        const variants = expandSearchToken(tok);
        let hitName = false;
        let hitCat = false;
        let hitBody = false;

        for (const v of variants) {
          if (!hitName && normName.includes(v)) hitName = true;
          if (!hitCat && normCat.includes(v)) hitCat = true;
          if (!hitBody && normBody.includes(v)) hitBody = true;
        }

        if (hitName || hitCat || hitBody) {
          matchedTokens += 1;
          if (hitName) score += 3;
          if (hitCat) score += 2;
          if (hitBody) score += 1;
        }
      }

      if (matchedTokens > 0) {
        if (matchedTokens === activeTokens.length) score += 4;
        scored.push({ fault: f, score });
      }
    }

    if (activeTokens.length > 0) {
      scored.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (sortByMostUsed) {
          const ca = usageMap[a.fault.id]?.count ?? 0;
          const cb = usageMap[b.fault.id]?.count ?? 0;
          if (cb !== ca) return cb - ca;
        }
        return (b.fault.isCustom ? 1 : 0) - (a.fault.isCustom ? 1 : 0);
      });
      return scored.map((s) => s.fault);
    }

    const list = scored.map((s) => s.fault);
    if (sortByMostUsed) {
      return [...list].sort((a, b) => {
        const ca = usageMap[a.id]?.count ?? 0;
        const cb = usageMap[b.id]?.count ?? 0;
        if (cb !== ca) return cb - ca;
        return (b.isCustom ? 1 : 0) - (a.isCustom ? 1 : 0);
      });
    }
    return list;
  }, [allFaults, activeCategory, searchQuery, sortByMostUsed, usageMap]);

  const handleOpenAddFault = () => {
    setForm(EMPTY_FORM);
    setFormError(null);
    setShowEditor(true);
  };

  const handleOpenEditFault = (fault: ElectricalFaultItem) => {
    setForm({
      id: fault.id,
      name: fault.name,
      category: fault.category,
      severity: fault.severity,
      symptoms: fault.symptoms,
      causesText: fault.causes.join('\n'),
      inspectionStepsText: fault.inspectionSteps.join('\n'),
      treatmentText: fault.treatment.join('\n'),
      toolsText: fault.tools.join('، '),
      estimatedTime: fault.estimatedTime,
      preventionTip: fault.preventionTip,
      beforeImageUrl: fault.beforeImageUrl,
      afterImageUrl: fault.afterImageUrl,
      projectName: fault.projectName ?? '',
      location: fault.location ?? '',
    });
    setFormError(null);
    setShowEditor(true);
  };

  const handleUploadFaultPhoto = async (
    e: React.ChangeEvent<HTMLInputElement>,
    slot: 'beforeImageUrl' | 'afterImageUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressWorkshopImage(file, 720, 0.72);
      setForm((prev) => ({ ...prev, [slot]: compressed }));
    } catch {
      showToast('تعذر تحميل الصورة');
    }
    e.target.value = '';
  };

  const previewNeedsHazard = faultNeedsHazardBanner({
    category: form.category,
    severity: form.severity,
    name: form.name,
    symptoms: form.symptoms,
  });

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('اكتب اسم العطل أولاً');
      return;
    }
    if (!form.symptoms.trim()) {
      setFormError('اكتب أعراض العطل حتى يسهل تشخيصه لاحقاً');
      return;
    }
    const splitLines = (txt: string) =>
      txt
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
    const splitTools = (txt: string) =>
      txt
        .split(/[\n،,]+/)
        .map((t) => t.trim())
        .filter(Boolean);

    const nowIso = new Date().toISOString();
    const saved: ElectricalFaultItem = {
      id: form.id || `custom_fault_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: form.name.trim(),
      category: form.category,
      severity: form.severity,
      hasHazardBanner: previewNeedsHazard,
      symptoms: form.symptoms.trim(),
      causes: splitLines(form.causesText),
      inspectionSteps: splitLines(form.inspectionStepsText),
      treatment: splitLines(form.treatmentText),
      tools: splitTools(form.toolsText),
      estimatedTime: form.estimatedTime.trim() || 'غير محدد',
      preventionTip: form.preventionTip.trim(),
      beforeImageUrl: form.beforeImageUrl,
      afterImageUrl: form.afterImageUrl,
      projectName: form.projectName.trim() || undefined,
      location: form.location.trim() || undefined,
      isCustom: true,
      createdAt: form.id ? customFaults.find((x) => x.id === form.id)?.createdAt ?? nowIso : nowIso,
      updatedAt: nowIso,
    };

    onSaveCustomFault(saved);
    setShowEditor(false);
    setExpandedFaultId(saved.id);
    if (auth.currentUser && typeof navigator !== 'undefined' && navigator.onLine) {
      void submitFaultForApproval({
        id: `fsub_${saved.id}`,
        titleAr: saved.name,
        categoryAr: FAULT_CATEGORY_MAP[saved.category]?.label || 'عام',
        symptomsAr: saved.symptoms,
        causesAr: saved.causes.join(' | '),
        solutionAr: saved.treatment.join(' | '),
        safetyNoteAr: saved.preventionTip || '',
        submittedByUid: auth.currentUser.uid,
        submittedByName: auth.currentUser.displayName || 'كهربائي',
        status: 'pending',
        createdAt: Date.now(),
      }).catch(() => undefined);
      showToast('انحفظ العطل محلياً وانرسل لموافقة المشرف للنشر العام');
    } else {
      showToast(form.id ? 'تحدّث العطل بنجاح' : 'انحفظ العطل الجديد بالدليل');
    }
  };

  // Export & Import JSON backup for Custom Faults
  const handleExportCustomJson = () => {
    if (customFaults.length === 0) {
      showToast('ماكو أعطال مضافة يدوياً للتصدير');
      return;
    }
    const data = JSON.stringify(
      { version: 1, exportedAt: new Date().toISOString(), customFaults },
      null,
      2
    );
    const blob = new Blob([data], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `custom-faults-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`تم تصدير ${customFaults.length} عطل مخصص`);
  };

  const handleImportCustomJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const list = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed.customFaults)
          ? parsed.customFaults
          : [];
        const valid = list.filter(
          (x: unknown): x is ElectricalFaultItem =>
            Boolean(x) &&
            typeof x === 'object' &&
            typeof (x as ElectricalFaultItem).name === 'string' &&
            typeof (x as ElectricalFaultItem).symptoms === 'string'
        );
        if (valid.length === 0) {
          showToast('الملف لا يحتوي أعطالاً صالحة');
          return;
        }
        onImportCustomFaults(valid);
        showToast(`تم استيراد ${valid.length} عطل بنجاح`);
      } catch {
        showToast('تعذر قراءة ملف النسخة الاحتياطية');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Wizard helpers
  const openWizard = () => {
    setWizardNodeId(null);
    setWizardHistory([]);
    setWizardResultIds(null);
    setShowWizard(true);
  };

  const answerWizard = (answer: 'yes' | 'no') => {
    if (!wizardNodeId) return;
    const node = DIAGNOSTIC_NODES[wizardNodeId];
    if (!node) return;
    const nextNodeId = answer === 'yes' ? node.yesNext : node.noNext;
    const resultIds = answer === 'yes' ? node.yesFaultIds : node.noFaultIds;
    setWizardHistory((prev) => [...prev, wizardNodeId]);
    if (nextNodeId) {
      setWizardNodeId(nextNodeId);
    } else if (resultIds && resultIds.length > 0) {
      setWizardResultIds(resultIds);
      setWizardNodeId(null);
    }
  };

  const stepBackWizard = () => {
    if (wizardResultIds) {
      const prevNode = wizardHistory[wizardHistory.length - 1] ?? null;
      setWizardHistory((h) => h.slice(0, -1));
      setWizardResultIds(null);
      setWizardNodeId(prevNode);
      return;
    }
    if (wizardHistory.length > 0) {
      const prevNode = wizardHistory[wizardHistory.length - 1];
      setWizardHistory((h) => h.slice(0, -1));
      setWizardNodeId(prevNode);
    } else {
      setWizardNodeId(null);
    }
  };

  const handleShareFault = async (fault: ElectricalFaultItem) => {
    const res = await shareTextViaWhatsAppOrSystem(
      `عطل: ${fault.name}`,
      formatFaultShareText(fault)
    );
    if (res === 'copied') showToast('تم نسخ خطوات الفحص والعلاج للمشاركة');
  };

  const formatLogDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('ar-IQ', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return iso.slice(0, 10);
    }
  };

  return (
    <div className="relative flex-1 min-h-0 flex flex-col bg-[#eef5ff] dark:bg-[#181c22] overflow-hidden">
      {/* Hidden JSON import input */}
      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleImportCustomJson}
      />

      {/* Single-Row Compact Icon-Only Toolbar */}
      <div className="shrink-0 bg-[#f4f8ff] dark:bg-[#1c222b] border-b border-blue-200/70 dark:border-[#2c3442] px-2.5 py-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {canEditFaults && (
          <button
            type="button"
            onClick={handleOpenAddFault}
            title="أضف عطل صار وياي"
            aria-label="أضف عطل صار وياي"
            className="h-8 w-8 rounded-lg bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shadow-xs shrink-0 cursor-pointer active:scale-95 transition-transform"
          >
            <Plus className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={openWizard}
          title="شخّص العطل بأسئلة نعم / لا"
          aria-label="شخّص العطل بأسئلة نعم / لا"
          className="h-8 w-8 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shadow-xs shrink-0 cursor-pointer active:scale-95 transition-transform"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setSortByMostUsed((s) => !s)}
          title={sortByMostUsed ? 'الترتيب حسب الأكثر استخداماً' : 'الترتيب الافتراضي'}
          aria-label={sortByMostUsed ? 'الترتيب حسب الأكثر استخداماً' : 'الترتيب الافتراضي'}
          className={`h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
            sortByMostUsed
              ? 'bg-blue-600 border-blue-500 text-white'
              : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200 hover:border-blue-400'
          }`}
        >
          <ArrowUpDown className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={handleExportCustomJson}
          title="تصدير نسخة احتياطية للأعطال المضافة"
          aria-label="تصدير نسخة احتياطية للأعطال المضافة"
          className="h-8 w-8 rounded-lg bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-400 hover:border-blue-400 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => importInputRef.current?.click()}
          title="استيراد نسخة احتياطية للأعطال المضافة"
          aria-label="استيراد نسخة احتياطية للأعطال المضافة"
          className="h-8 w-8 rounded-lg bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200 hover:border-blue-400 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
        </button>

        <span className="mr-auto text-[11px] font-bold text-slate-500 dark:text-slate-400 font-mono-tech tabular-nums shrink-0 pl-1">
          {filteredFaults.length} عطل
          {sortByMostUsed ? ' · الأكثر استخداماً' : ''}
        </span>
      </div>

      {/* Instant Search + Ask AI Button + 10-Category Filter Strip */}
      <div className="shrink-0 px-3 pt-2.5 pb-1.5 space-y-2">
        <div className="flex items-center gap-1.5">
          <div className="flex-1 min-w-0 flex items-center gap-2 bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-xl px-3 h-10 shadow-xs">
            <Search className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim().length >= 3 && filteredFaults.length === 0) {
                  void handleAskAiFault();
                }
              }}
              placeholder="ابحث بعرض العطل أو اسمه (مثلاً: يطق، شرارة، سبلت)..."
              className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleAskAiFault()}
            disabled={aiFaultLoading}
            title="اسأل الذكاء الاصطناعي عن هذا العطل"
            aria-label="اسأل الذكاء الاصطناعي عن هذا العطل"
            className="h-9 w-9 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white flex items-center justify-center shadow-xs shrink-0 cursor-pointer active:scale-95 transition-transform"
          >
            {aiFaultLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border shrink-0 cursor-pointer transition-colors ${
              activeCategory === 'all'
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-white dark:bg-[#222831] border-blue-200/80 dark:border-[#303947] text-slate-600 dark:text-slate-300'
            }`}
          >
            الكل ({allFaults.length})
          </button>
          {FAULT_CATEGORIES.map((cat) => {
            const count = allFaults.filter((f) => f.category === cat.id).length;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(active ? 'all' : cat.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-white dark:bg-[#222831] border-blue-200/80 dark:border-[#303947] text-slate-600 dark:text-slate-300'
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Scrollable Fault Cards */}
      <main className="flex-1 min-h-0 overflow-y-auto px-3 pb-24 space-y-2.5 pt-1">
        {/* AI Troubleshooting Loading / Error / Result Card */}
        {aiFaultLoading && (
          <div className="bg-white dark:bg-[#222831] border border-blue-300 dark:border-blue-500/50 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3 min-w-0">
              <Loader2 className="w-5 h-5 text-blue-600 dark:text-blue-400 animate-spin shrink-0" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                  ديتحلل العطل بالذكاء الاصطناعي...
                </div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                  قد يستغرق بضع ثوانٍ لاقتراح خطوات الفحص والعلاج
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCancelAiFault}
              title="إلغاء البحث"
              aria-label="إلغاء البحث"
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#191f28] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {aiFaultError && !aiFaultLoading && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-2xl p-3.5 space-y-2.5 text-xs text-amber-900 dark:text-amber-200 font-bold">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div className="space-y-1 min-w-0">
                  <p className="leading-relaxed">{aiFaultError.message}</p>
                  {aiFaultError.code && (
                    <span className="inline-block font-mono-tech text-[10px] text-amber-700/80 dark:text-amber-300/80" dir="ltr">
                      {aiFaultError.code}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAiFaultError(null)}
                aria-label="إغلاق"
                className="p-0.5 text-amber-700 dark:text-amber-300 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {aiFaultError.retryable !== false && lastAiQuery.length >= 3 && (
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => void handleAskAiFault(lastAiQuery)}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>إعادة المحاولة</span>
                </button>
              </div>
            )}
          </div>
        )}

        {aiFaultResult && !aiFaultLoading && (
          <article className="bg-white dark:bg-[#222831] border-2 border-blue-500/70 rounded-2xl overflow-hidden shadow-md">
            {(aiFaultResult.hasHazardBanner ||
              faultNeedsHazardBanner({
                category: aiFaultResult.category,
                severity: aiFaultResult.severity,
                name: aiFaultResult.name,
                symptoms: aiFaultResult.symptoms,
              })) && (
              <div className="bg-red-600 text-white px-3.5 py-2 flex items-center gap-2 text-xs font-extrabold">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{HAZARD_BANNER_TEXT}</span>
              </div>
            )}

            <div className="p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>إجابة الذكاء الاصطناعي</span>
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="text-slate-600 dark:text-slate-300">
                      {FAULT_CATEGORY_MAP[aiFaultResult.category]?.label ?? 'عام'}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <span
                      className={`px-2 py-0.5 rounded-md border ${(SEVERITY_META[aiFaultResult.severity] ?? SEVERITY_META.medium).bgClass} ${(SEVERITY_META[aiFaultResult.severity] ?? SEVERITY_META.medium).borderClass} ${(SEVERITY_META[aiFaultResult.severity] ?? SEVERITY_META.medium).textClass}`}
                    >
                      {(SEVERITY_META[aiFaultResult.severity] ?? SEVERITY_META.medium).label}
                    </span>
                  </div>
                  <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    {aiFaultResult.name}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {aiFaultResult.symptoms}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setAiFaultResult(null)}
                  title="إغلاق النتيجة"
                  className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {aiFaultResult.causes.length > 0 && (
                <div className="space-y-1">
                  <h4 className="text-xs font-extrabold text-amber-700 dark:text-amber-300">
                    الأسباب المحتملة (من الأكثر شيوعاً):
                  </h4>
                  <ul className="list-disc list-inside space-y-0.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {aiFaultResult.causes.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              {aiFaultResult.inspectionSteps.length > 0 && (
                <div className="space-y-1">
                  <h4 className="text-xs font-extrabold text-blue-700 dark:text-blue-300">
                    طريقة الفحص خطوة بخطوة:
                  </h4>
                  <ol className="list-decimal list-inside space-y-0.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {aiFaultResult.inspectionSteps.map((st, idx) => (
                      <li key={idx}>{st}</li>
                    ))}
                  </ol>
                </div>
              )}

              {aiFaultResult.treatment.length > 0 && (
                <div className="space-y-1">
                  <h4 className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                    العلاج والحل:
                  </h4>
                  <ul className="list-disc list-inside space-y-0.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {aiFaultResult.treatment.map((tr, idx) => (
                      <li key={idx}>{tr}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/70 dark:border-[#303947] rounded-xl px-3 py-2">
                {aiFaultResult.tools.length > 0 && (
                  <span>الأدوات: {aiFaultResult.tools.join('، ')}</span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  {aiFaultResult.estimatedTime}
                </span>
              </div>

              {aiFaultResult.preventionTip && (
                <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-xl px-3 py-2 leading-relaxed">
                  نصيحة وقاية: {aiFaultResult.preventionTip}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const savedCopy: ElectricalFaultItem = {
                      ...aiFaultResult,
                      id: `custom_fault_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                      isCustom: true,
                    };
                    onSaveCustomFault(savedCopy);
                    setAiFaultResult(null);
                    setExpandedFaultId(savedCopy.id);
                    showToast('انحفظ التشخيص داخل دليلك الخاص');
                  }}
                  className="flex-1 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>حفظ في دليلي</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareFault(aiFaultResult)}
                  title="مشاركة التشخيص"
                  aria-label="مشاركة التشخيص"
                  className="w-9 h-9 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </article>
        )}

        {filteredFaults.length === 0 ? (
          <div className="mt-10 mx-auto max-w-sm bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-6 text-center space-y-3 shadow-xs">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Wrench className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                ما لقينا عطل مطابق
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                تگدر تسأل الذكاء الاصطناعي عن هذا العطل أو تضيفه يدوياً لدليلك الخاص حتى ترجع له بسرعة.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {searchQuery.trim().length >= 3 && (
                <button
                  type="button"
                  onClick={() => void handleAskAiFault()}
                  disabled={aiFaultLoading}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>اسأل الذكاء الاصطناعي</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenAddFault}
                className="px-4 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300 text-xs font-bold cursor-pointer"
              >
                أضف عطل صار وياي
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('all');
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                عرض الكل
              </button>
            </div>
          </div>
        ) : (
          filteredFaults.map((fault) => {
            const isExpanded = expandedFaultId === fault.id;
            const hazard = faultNeedsHazardBanner(fault);
            const sev = SEVERITY_META[fault.severity] ?? SEVERITY_META.medium;
            const usage = usageMap[fault.id];
            const occurrenceCount = usage?.count ?? 0;

            return (
              <article
                key={fault.id}
                className="bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] rounded-2xl overflow-hidden shadow-xs"
              >
                {/* Automatic Red Safety Banner */}
                {hazard && (
                  <div className="bg-red-600 text-white px-3 py-1.5 text-[11px] font-extrabold flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span>{HAZARD_BANNER_TEXT.replace(/^⚠\s*/, '')}</span>
                  </div>
                )}

                {/* Card Header (clickable to expand/collapse) */}
                <button
                  type="button"
                  onClick={() => setExpandedFaultId(isExpanded ? null : fault.id)}
                  className="w-full p-3 text-right flex items-start justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h3 className="font-display text-sm sm:text-[15px] font-extrabold text-slate-900 dark:text-white leading-snug">
                        {fault.name}
                      </h3>
                      {fault.isCustom && (
                        <span className="text-[10px] font-extrabold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/20 px-1.5 py-0.5 rounded">
                          مضاف
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <span>{FAULT_CATEGORY_MAP[fault.category]?.label ?? 'عام'}</span>
                      <span>·</span>
                      <span className={sev.textClass}>{sev.label}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {fault.estimatedTime}
                      </span>
                      {occurrenceCount > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-blue-700 dark:text-blue-400 font-bold font-mono-tech tabular-nums">
                            تكرر {occurrenceCount}×
                          </span>
                        </>
                      )}
                    </div>

                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {fault.symptoms}
                    </p>
                  </div>

                  <span className="w-8 h-8 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5">
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>

                {/* Quick Action Strip */}
                <div className="px-3 pb-2.5 flex items-center justify-between gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      onLogOccurrence(fault.id);
                      showToast(`تم تسجيل حدوث «${fault.name}» بتاريخ اليوم`);
                    }}
                    className="h-8 px-2.5 rounded-lg bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 border border-blue-200 dark:border-blue-800/60 text-blue-700 dark:text-blue-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer active:scale-95 transition-transform"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>صار وياي هذا العطل{occurrenceCount > 0 ? ` (${occurrenceCount})` : ''}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleShareFault(fault)}
                      title="مشاركة خطوات الفحص والعلاج عبر واتساب"
                      className="w-8 h-8 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-100 dark:hover:bg-[#2a3340] text-blue-700 dark:text-blue-400 flex items-center justify-center cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setReportTargetFault(fault)}
                      title="إبلاغ عن العطل"
                      className="w-8 h-8 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-rose-100 dark:hover:bg-rose-500/20 text-slate-500 hover:text-rose-600 dark:text-slate-400 flex items-center justify-center cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </button>

                    {canEditFaults && fault.isCustom && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenEditFault(fault)}
                          title="تعديل العطل"
                          className="w-8 h-8 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-100 dark:hover:bg-[#2a3340] text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFault(fault)}
                          title="حذف العطل"
                          className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-600 dark:text-red-400 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="px-3 pb-3 pt-2 border-t border-blue-100 dark:border-[#2e3643] space-y-3 bg-[#f4f8ff]/60 dark:bg-[#191f28]/60">
                    {/* Causes */}
                    {fault.causes.length > 0 && (
                      <section className="space-y-1">
                        <h4 className="font-display text-xs font-extrabold text-amber-700 dark:text-amber-400">
                          الأسباب الشائعة (الأكثر احتمالاً أولاً)
                        </h4>
                        <ol className="list-decimal list-inside space-y-1 text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                          {fault.causes.map((c, i) => (
                            <li key={i}>{c}</li>
                          ))}
                        </ol>
                      </section>
                    )}

                    {/* Inspection Steps */}
                    {fault.inspectionSteps.length > 0 && (
                      <section className="space-y-1">
                        <h4 className="font-display text-xs font-extrabold text-blue-700 dark:text-blue-400">
                          خطوات الفحص بالترتيب
                        </h4>
                        <ol className="list-decimal list-inside space-y-1 text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                          {fault.inspectionSteps.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ol>
                      </section>
                    )}

                    {/* Treatment */}
                    {fault.treatment.length > 0 && (
                      <section className="space-y-1">
                        <h4 className="font-display text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                          العلاج والحل العملي
                        </h4>
                        <ul className="list-disc list-inside space-y-1 text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                          {fault.treatment.map((t, i) => (
                            <li key={i}>{t}</li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {/* Tools */}
                    {fault.tools.length > 0 && (
                      <section className="space-y-1">
                        <h4 className="font-display text-xs font-extrabold text-slate-700 dark:text-slate-300">
                          الأدوات المطلوبة
                        </h4>
                        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {fault.tools.join(' · ')}
                        </p>
                      </section>
                    )}

                    {/* Prevention Tip */}
                    {fault.preventionTip && (
                      <section className="bg-white dark:bg-[#222831] border border-emerald-200/80 dark:border-emerald-800/50 rounded-xl p-2.5">
                        <div className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 mb-0.5">
                          نصيحة وقاية حتى ما يتكرر
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                          {fault.preventionTip}
                        </p>
                      </section>
                    )}

                    {/* Before / After Photos for custom faults */}
                    {(fault.beforeImageUrl || fault.afterImageUrl) && (
                      <div className="grid grid-cols-2 gap-2">
                        {fault.beforeImageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomImg({ src: fault.beforeImageUrl!, label: 'صورة قبل التصليح' })
                            }
                            className="rounded-xl overflow-hidden border border-blue-200 dark:border-[#303947] bg-white dark:bg-[#222831] cursor-pointer"
                          >
                            <img
                              src={fault.beforeImageUrl}
                              alt="قبل التصليح"
                              className="w-full h-28 object-cover"
                            />
                            <div className="text-[10px] font-bold py-1 text-slate-600 dark:text-slate-300">
                              قبل التصليح
                            </div>
                          </button>
                        )}
                        {fault.afterImageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomImg({ src: fault.afterImageUrl!, label: 'صورة بعد التصليح' })
                            }
                            className="rounded-xl overflow-hidden border border-blue-200 dark:border-[#303947] bg-white dark:bg-[#222831] cursor-pointer"
                          >
                            <img
                              src={fault.afterImageUrl}
                              alt="بعد التصليح"
                              className="w-full h-28 object-cover"
                            />
                            <div className="text-[10px] font-bold py-1 text-slate-600 dark:text-slate-300">
                              بعد التصليح
                            </div>
                          </button>
                        )}
                      </div>
                    )}

                    {/* Custom project / location metadata */}
                    {(fault.projectName || fault.location) && (
                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        {fault.projectName && (
                          <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400">
                            <FolderKanban className="w-3.5 h-3.5" />
                            {fault.projectName}
                          </span>
                        )}
                        {fault.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" />
                            {fault.location}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Logged Occurrence Dates */}
                    {usage && usage.dates.length > 0 && (
                      <section className="pt-1 border-t border-slate-200/70 dark:border-[#303947]">
                        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                          سجل المرات اللي صادفك بيها ({usage.count}):
                        </div>
                        <div className="text-[11px] font-mono-tech text-slate-600 dark:text-slate-300 leading-relaxed">
                          {usage.dates.slice(0, 8).map(formatLogDate).join('  ·  ')}
                        </div>
                      </section>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}

        {/* Official Footer */}
        <footer className="pt-4 pb-2 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
          {APP_OFFICIAL_FOOTER}
        </footer>
      </main>

      {/* Interactive Diagnostic Wizard Modal ("شخّص بالأسئلة") */}
      {showWizard && (
        <div
          onClick={() => setShowWizard(false)}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[86dvh] bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 bg-emerald-600 text-white shrink-0">
              <div className="flex items-center gap-2 font-display text-sm font-extrabold">
                <HelpCircle className="w-4 h-4" />
                <span>شخّص العطل بالأسئلة</span>
              </div>
              <button
                type="button"
                onClick={() => setShowWizard(false)}
                className="p-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {!wizardNodeId && !wizardResultIds && (
                <>
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    اختار شنو الأعراض اللي جاي تشوفها هسه:
                  </p>
                  <div className="space-y-2">
                    {DIAGNOSTIC_STARTS.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setWizardHistory([]);
                          setWizardResultIds(null);
                          setWizardNodeId(st.startNodeId);
                        }}
                        className="w-full text-right px-3.5 py-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947] hover:border-emerald-500 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 cursor-pointer transition-colors"
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {wizardNodeId && DIAGNOSTIC_NODES[wizardNodeId] && (
                <div className="space-y-4 py-2">
                  <div className="bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 text-center">
                    <p className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-relaxed">
                      {DIAGNOSTIC_NODES[wizardNodeId].question}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => answerWizard('yes')}
                      className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-extrabold text-sm cursor-pointer active:scale-95 transition-transform"
                    >
                      نعم
                    </button>
                    <button
                      type="button"
                      onClick={() => answerWizard('no')}
                      className="py-3 rounded-xl bg-slate-200 dark:bg-[#2a3340] hover:bg-slate-300 dark:hover:bg-[#354052] text-slate-900 dark:text-white font-display font-extrabold text-sm cursor-pointer active:scale-95 transition-transform"
                    >
                      لا
                    </button>
                  </div>
                </div>
              )}

              {wizardResultIds && (
                <div className="space-y-3">
                  <p className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                    أقرب احتمال للعطل حسب إجاباتك:
                  </p>
                  {wizardResultIds.map((fid) => {
                    const fault = faultById.get(fid);
                    if (!fault) return null;
                    return (
                      <div
                        key={fid}
                        className="border border-blue-200 dark:border-[#303947] rounded-2xl overflow-hidden bg-[#f4f8ff] dark:bg-[#191f28]"
                      >
                        {faultNeedsHazardBanner(fault) && (
                          <div className="bg-red-600 text-white px-3 py-1 text-[11px] font-extrabold flex items-center gap-1.5">
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                            <span>{HAZARD_BANNER_TEXT.replace(/^⚠\s*/, '')}</span>
                          </div>
                        )}
                        <div className="p-3 space-y-2">
                          <h4 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                            {fault.name}
                          </h4>
                          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                            {fault.symptoms}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setShowWizard(false);
                              setActiveCategory('all');
                              setSearchQuery('');
                              setExpandedFaultId(fault.id);
                            }}
                            className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                          >
                            فتح خطوات الفحص والعلاج
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {(wizardNodeId || wizardResultIds) && (
              <div className="px-4 py-2.5 border-t border-blue-100 dark:border-[#303947] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={stepBackWizard}
                  title="رجوع"
                  aria-label="رجوع"
                  className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWizardNodeId(null);
                    setWizardHistory([]);
                    setWizardResultIds(null);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>إعادة التشخيص</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Custom Fault Add/Edit Modal */}
      {showEditor && (
        <div
          onClick={() => setShowEditor(false)}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
        >
          <form
            onSubmit={handleSubmitForm}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90dvh] bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-blue-100 dark:border-[#303947] shrink-0">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                {form.id ? 'تعديل العطل المضاف' : 'أضف عطل صار وياي'}
              </h3>
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {previewNeedsHazard && (
              <div className="bg-red-600 text-white px-4 py-1.5 text-[11px] font-extrabold flex items-center gap-1.5 shrink-0">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>سيتفعّل شريط التحذير الأحمر تلقائياً لهذا العطل</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {formError && (
                <div className="bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-bold rounded-xl px-3 py-2">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  اسم العطل *
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="مثلاً: السخان يضرب كهرباء خفيفة بالحنفية"
                  className="w-full h-10 px-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Category selector (custom buttons, no native select) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  التصنيف
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {FAULT_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, category: cat.id }))}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        form.category === cat.id
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200/70 dark:border-[#303947] text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Severity selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  درجة الخطورة
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as FaultSeverity[]).map((sv) => {
                    const meta = SEVERITY_META[sv];
                    const active = form.severity === sv;
                    return (
                      <button
                        key={sv}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, severity: sv }))}
                        className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                          active
                            ? `${meta.bgClass} ${meta.borderClass} ${meta.textClass}`
                            : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200/70 dark:border-[#303947] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  الأعراض (شنو صار بالضبط؟) *
                </label>
                <textarea
                  rows={2}
                  value={form.symptoms}
                  onChange={(e) => setForm((p) => ({ ...p, symptoms: e.target.value }))}
                  placeholder="وصف سريع للأعراض..."
                  className="w-full p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  الأسباب المحتملة (كل سبب بسطر)
                </label>
                <textarea
                  rows={2}
                  value={form.causesText}
                  onChange={(e) => setForm((p) => ({ ...p, causesText: e.target.value }))}
                  placeholder="مثال: هيتر مسرّب&#10;إيرث مقطوع"
                  className="w-full p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  خطوات الفحص (كل خطوة بسطر)
                </label>
                <textarea
                  rows={2}
                  value={form.inspectionStepsText}
                  onChange={(e) => setForm((p) => ({ ...p, inspectionStepsText: e.target.value }))}
                  className="w-full p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  الحل / العلاج (كل خطوة بسطر)
                </label>
                <textarea
                  rows={2}
                  value={form.treatmentText}
                  onChange={(e) => setForm((p) => ({ ...p, treatmentText: e.target.value }))}
                  className="w-full p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    الأدوات المطلوبة
                  </label>
                  <input
                    type="text"
                    value={form.toolsText}
                    onChange={(e) => setForm((p) => ({ ...p, toolsText: e.target.value }))}
                    placeholder="مالتيميتر، درنفيس عازل"
                    className="w-full h-9 px-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-semibold text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    الوقت التقريبي
                  </label>
                  <input
                    type="text"
                    value={form.estimatedTime}
                    onChange={(e) => setForm((p) => ({ ...p, estimatedTime: e.target.value }))}
                    placeholder="20–40 دقيقة"
                    className="w-full h-9 px-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-semibold text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  نصيحة الوقاية
                </label>
                <input
                  type="text"
                  value={form.preventionTip}
                  onChange={(e) => setForm((p) => ({ ...p, preventionTip: e.target.value }))}
                  placeholder="نصيحة حتى ما يرجع العطل"
                  className="w-full h-9 px-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-semibold text-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Optional Project & Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    المشروع (اختياري)
                  </label>
                  <input
                    type="text"
                    list="fault-projects-list"
                    value={form.projectName}
                    onChange={(e) => setForm((p) => ({ ...p, projectName: e.target.value }))}
                    placeholder="اسم المشروع"
                    className="w-full h-9 px-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-semibold text-slate-900 dark:text-slate-100"
                  />
                  <datalist id="fault-projects-list">
                    {savedProjects.map((sp) => (
                      <option key={sp.id} value={sp.nameAr} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    المكان (اختياري)
                  </label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                    placeholder="المطبخ، البنل، السطح..."
                    className="w-full h-9 px-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-semibold text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Before / After Photos */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="space-y-1.5">
                  <input
                    ref={beforeInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadFaultPhoto(e, 'beforeImageUrl')}
                  />
                  <button
                    type="button"
                    onClick={() => beforeInputRef.current?.click()}
                    className="w-full h-9 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>صورة قبل</span>
                  </button>
                  {form.beforeImageUrl && (
                    <div className="relative rounded-xl overflow-hidden border border-blue-200 dark:border-[#303947]">
                      <img src={form.beforeImageUrl} alt="قبل" className="w-full h-24 object-cover" />
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, beforeImageUrl: undefined }))}
                        className="absolute top-1 left-1 w-6 h-6 rounded-full bg-slate-950/75 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <input
                    ref={afterInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadFaultPhoto(e, 'afterImageUrl')}
                  />
                  <button
                    type="button"
                    onClick={() => afterInputRef.current?.click()}
                    className="w-full h-9 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>صورة بعد</span>
                  </button>
                  {form.afterImageUrl && (
                    <div className="relative rounded-xl overflow-hidden border border-blue-200 dark:border-[#303947]">
                      <img src={form.afterImageUrl} alt="بعد" className="w-full h-24 object-cover" />
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, afterImageUrl: undefined }))}
                        className="absolute top-1 left-1 w-6 h-6 rounded-full bg-slate-950/75 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="p-3 border-t border-blue-100 dark:border-[#303947] flex items-center gap-2 shrink-0">
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
              >
                {form.id ? 'حفظ التعديلات' : 'حفظ العطل'}
              </button>
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Custom Fault */}
      {confirmDeleteFault && (
        <div
          onClick={() => setConfirmDeleteFault(null)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              حذف العطل؟
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              سيتم نقل «{confirmDeleteFault.name}» إلى المحذوفات المؤقتة مع إمكانية التراجع الآن.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onDeleteCustomFault(confirmDeleteFault);
                  setConfirmDeleteFault(null);
                }}
                className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
              >
                حذف
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteFault(null)}
                className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Photo Lightbox */}
      {zoomImg && (
        <div
          onClick={() => setZoomImg(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 flex flex-col items-center justify-center p-4 gap-3"
        >
          <button
            type="button"
            onClick={() => setZoomImg(null)}
            className="self-end w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomImg.src}
            alt={zoomImg.label}
            className="max-h-[78dvh] max-w-full rounded-xl object-contain"
          />
          <p className="text-sm font-bold text-white">{zoomImg.label}</p>
        </div>
      )}

      {/* Inline Toast Feedback */}
      {feedbackMsg && (
        <div className="fixed bottom-[132px] left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold shadow-xl border border-slate-700 whitespace-nowrap">
          {feedbackMsg}
        </div>
      )}

      {reportTargetFault && (
        <ReportModal
          targetType="fault"
          targetId={reportTargetFault.id}
          targetTitle={reportTargetFault.name}
          onClose={() => setReportTargetFault(null)}
        />
      )}
    </div>
  );
};
