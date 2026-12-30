import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  Loader2,
  MessageCircleQuestion,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  StickyNote,
  Trash2,
  UserCheck,
  UserPlus,
  Wrench,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  ACADEMY_CATEGORIES,
  ACADEMY_CATEGORY_LABELS,
  ACADEMY_FAULTS,
  AcademyCategoryId,
  AcademyFaultCard,
} from '../data/faultAcademyData';
import type { ElectricalFaultItem, FaultCategoryId, FaultSeverity, FaultUsageMap } from '../types/faults';
import type { FieldNote } from '../types/notes';
import type { SavedProjectMeta } from '../utils/projectStore';
import type { UserRole } from '../types/roles';
import { buildApiUrl } from '../utils/apiUrl';
import { CustomerPickerDropdown } from './CustomerPickerDropdown';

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
  onSaveFaultToNotes?: (note: FieldNote) => void;
  trashCount?: number;
  onOpenTrash?: () => void;
  userRole?: UserRole;
  userDisplayName?: string;
}

interface FaultInquiryItem {
  id: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  category: Exclude<AcademyCategoryId, 'all'>;
  title: string;
  body: string;
  createdAt: number;
}

interface FaultInquiryCommentItem {
  id: string;
  inquiryId: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  text: string;
  createdAt: number;
}

const ROLE_BADGE_MAP: Record<UserRole, { label: string; cls: string }> = {
  electrician: { label: 'كهربائي', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/40' },
  company: { label: 'شركة', cls: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-400/40' },
  homeowner: { label: 'صاحب منزل', cls: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-400/40' },
};

interface HomeMemoryEntry {
  faultId: string;
  titleAr: string;
  category: Exclude<AcademyCategoryId, 'all'>;
  severity: 'high' | 'medium' | 'low';
  savedAt: number;
  whyHappened?: string;
  safeCheck?: string;
  callElectricianWhen?: string;
}

interface AiFaultDiagnosis {
  id: string;
  name: string;
  category: Exclude<AcademyCategoryId, 'all'>;
  severity: 'high' | 'medium' | 'low';
  hasHazard: boolean;
  symptoms: string;
  causes: string[];
  inspectionSteps: string[];
  treatment: string[];
  tools: string[];
  estimatedTime: string;
  preventionTip: string;
}

const HOME_MEMORY_KEY = 'kahrabji_home_fault_memory_v1';
const FAULT_CLIENT_LINKS_KEY = 'kahrabji_fault_client_links_v1';

function loadHomeMemory(): HomeMemoryEntry[] {
  try {
    const raw = localStorage.getItem(HOME_MEMORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHomeMemory(list: HomeMemoryEntry[]) {
  try {
    localStorage.setItem(HOME_MEMORY_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

function loadClientLinks(): Record<string, string> {
  try {
    const raw = localStorage.getItem(FAULT_CLIENT_LINKS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveClientLinks(map: Record<string, string>) {
  try {
    localStorage.setItem(FAULT_CLIENT_LINKS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

const SEVERITY_DOT: Record<'high' | 'medium' | 'low', { dot: string; label: string }> = {
  high: { dot: 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.7)]', label: 'عالي الخطورة' },
  medium: { dot: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]', label: 'متوسط' },
  low: { dot: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]', label: 'بسيط' },
};

function mapCategoryToAcademy(catRaw: string): Exclude<AcademyCategoryId, 'all'> {
  if (catRaw === 'lighting') return 'lighting';
  if (catRaw === 'sockets_switches') return 'sockets_switches';
  if (catRaw === 'ac_split' || catRaw === 'home_appliances' || catRaw === 'hvac_splits' || catRaw === 'appliances') {
    return 'ac_heaters';
  }
  return 'breakers_panel';
}

function mapCustomFaultToAcademy(f: ElectricalFaultItem): AcademyFaultCard {
  const cat = mapCategoryToAcademy(f.category);
  return {
    id: f.id,
    titleAr: f.name,
    category: cat,
    severity: f.severity,
    whyHappened:
      f.causes.length > 0
        ? `${f.symptoms} — غالباً يحدث بسبب: ${f.causes.join('، ')}.`
        : f.symptoms,
    safeCheck:
      f.inspectionSteps.length > 0
        ? f.inspectionSteps.slice(0, 2).join(' ')
        : 'أطفئ القاطع الخاص بالخط قبل أي فحص ظاهري من الخارج ولا تلمس الأسلاك المكشوفة.',
    callElectricianWhen:
      f.severity === 'high'
        ? 'هذا العطل يحمل خطراً مباشراً: أوقف التشغيل فوراً واستدعِ كهربائياً مختصاً قبل إعادة الكهرباء.'
        : 'اتصل بفني كهرباء إذا شممت رائحة حرق أو لاحظت سخونة أو عاد العطل مرة أخرى بعد الفحص الظاهري.',
  };
}

function aiDiagnosisToCard(d: AiFaultDiagnosis): AcademyFaultCard {
  return {
    id: d.id,
    titleAr: d.name,
    category: d.category,
    severity: d.severity,
    whyHappened:
      d.causes.length > 0
        ? `${d.symptoms} — الأسباب المحتملة: ${d.causes.join('، ')}.`
        : d.symptoms,
    safeCheck:
      d.inspectionSteps.length > 0
        ? d.inspectionSteps.join(' ')
        : 'أطفئ القاطع الخاص بالخط قبل أي فحص ظاهري وتأكد من غياب الجهد.',
    callElectricianWhen: d.hasHazard
      ? 'تنبيه خطورة عالية: أوقف التشغيل فوراً واستدعِ كهربائياً مختصاً لفحص التوصيلات.'
      : d.preventionTip || 'استدعِ كهربائياً مختصاً إذا استمر العطل أو لاحظت سخونة أو رائحة حرق.',
  };
}

export const FaultsWorkspace: React.FC<FaultsWorkspaceProps> = ({
  customFaults,
  savedProjects,
  seedFromNote,
  onClearSeedFromNote,
  onSaveCustomFault,
  onDeleteCustomFault,
  onLogOccurrence,
  onSaveFaultToNotes,
  userRole = 'electrician',
  userDisplayName,
}) => {
  const isHomeowner = userRole === 'homeowner';
  const [viewMode, setViewMode] = useState<'list' | 'memory' | 'inquiries' | 'ai_chat'>('list');
  const [category, setCategory] = useState<AcademyCategoryId>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [memory, setMemory] = useState<HomeMemoryEntry[]>(() => loadHomeMemory());
  const [clientLinks, setClientLinks] = useState<Record<string, string>>(() => loadClientLinks());
  const [linkingFaultId, setLinkingFaultId] = useState<string | null>(null);
  const [customClientName, setCustomClientName] = useState('');
  const [statusToast, setStatusToast] = useState<string | null>(null);

  // Add Custom Fault Modal State
  const [showAddFaultModal, setShowAddFaultModal] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftCategory, setDraftCategory] = useState<FaultCategoryId>('breakers_panel');
  const [draftSeverity, setDraftSeverity] = useState<FaultSeverity>('medium');
  const [draftSymptoms, setDraftSymptoms] = useState('');
  const [draftCauses, setDraftCauses] = useState('');
  const [draftSafeCheck, setDraftSafeCheck] = useState('');
  const [draftPrevention, setDraftPrevention] = useState('');

  // AI Fault Search State
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiFaultDiagnosis | null>(null);
  const [aiExpanded, setAiExpanded] = useState(true);
  const [aiSavedToFaults, setAiSavedToFaults] = useState(false);

  // Interactive AI Troubleshooting Chat State (persisted in localStorage)
  interface AiChatMsg {
    id: string;
    role: 'user' | 'assistant';
    text: string;
    solved?: boolean;
    followUpOptions?: string[];
    faultSummary?: Omit<AiFaultDiagnosis, 'id' | 'estimatedTime'>;
    savedToFaults?: boolean;
  }
  interface AiChatThread {
    id: string;
    title: string;
    updatedAt: number;
    messages: AiChatMsg[];
  }
  const AI_CHAT_STORAGE_KEY = 'kahrabji_ai_chat_history_v1';
  const createWelcomeMsg = (): AiChatMsg => ({
    id: 'ai_welcome',
    role: 'assistant',
    text: 'أهلاً بك! صف لي العطل الكهربائي اللي تواجهه الآن، وراح أسألك أسئلة سريعة خطوة بخطوة حتى نوصّل للحل النهائي.',
  });
  const createEmptyThread = (): AiChatThread => ({
    id: `thread_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: 'محادثة جديدة',
    updatedAt: Date.now(),
    messages: [createWelcomeMsg()],
  });
  const loadStoredThreads = (): AiChatThread[] => {
    try {
      const raw = localStorage.getItem(AI_CHAT_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (t): t is AiChatThread =>
            Boolean(t && typeof t.id === 'string' && Array.isArray(t.messages) && t.messages.length > 0)
        );
      }
    } catch {
      // ignore corrupted storage
    }
    return [];
  };

  const [chatThreads, setChatThreads] = useState<AiChatThread[]>(() => loadStoredThreads());
  const [activeThreadId, setActiveThreadId] = useState<string>(() => {
    const stored = loadStoredThreads();
    return stored[0]?.id || `thread_${Date.now()}`;
  });
  const [showChatHistory, setShowChatHistory] = useState(false);
  const [chatMessages, setChatMessages] = useState<AiChatMsg[]>(() => {
    const stored = loadStoredThreads();
    return stored[0]?.messages || [createWelcomeMsg()];
  });
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Persist current chat messages into the thread list & localStorage whenever user interacts
  useEffect(() => {
    const hasUserMessage = chatMessages.some((m) => m.role === 'user');
    if (!hasUserMessage) return;
    const firstUserText = chatMessages.find((m) => m.role === 'user')?.text?.trim() || 'محادثة تشخيص';
    const title = firstUserText.slice(0, 60);
    setChatThreads((prev) => {
      const existing = prev.find((t) => t.id === activeThreadId);
      const updatedThread: AiChatThread = {
        id: activeThreadId,
        title: existing && existing.title !== 'محادثة جديدة' ? existing.title : title,
        updatedAt: Date.now(),
        messages: chatMessages.slice(-60),
      };
      const next = [updatedThread, ...prev.filter((t) => t.id !== activeThreadId)].slice(0, 25);
      try {
        localStorage.setItem(AI_CHAT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, [chatMessages, activeThreadId]);

  const startNewChatThread = () => {
    const fresh = createEmptyThread();
    setActiveThreadId(fresh.id);
    setChatMessages(fresh.messages);
    setChatError(null);
    setChatInput('');
    setShowChatHistory(false);
  };

  const openSavedChatThread = (thread: AiChatThread) => {
    setActiveThreadId(thread.id);
    setChatMessages(thread.messages.length ? thread.messages : [createWelcomeMsg()]);
    setChatError(null);
    setShowChatHistory(false);
  };

  const deleteSavedChatThread = (threadId: string) => {
    setChatThreads((prev) => {
      const next = prev.filter((t) => t.id !== threadId);
      try {
        localStorage.setItem(AI_CHAT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (activeThreadId === threadId) {
      const fresh = createEmptyThread();
      setActiveThreadId(fresh.id);
      setChatMessages(fresh.messages);
      setChatError(null);
    }
  };

  // Community Fault Inquiries State (Firestore)
  const [inquiries, setInquiries] = useState<FaultInquiryItem[]>([]);
  const [inquiriesLoading, setInquiriesLoading] = useState(false);
  const [showAddInquiry, setShowAddInquiry] = useState(false);
  const [inqText, setInqText] = useState('');
  const [inqSubmitting, setInqSubmitting] = useState(false);
  const [expandedInqId, setExpandedInqId] = useState<string | null>(null);
  const [inqComments, setInqComments] = useState<Record<string, FaultInquiryCommentItem[]>>({});
  const [commentDraft, setCommentDraft] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);

  // Listen to public fault inquiries when Inquiries tab is active
  useEffect(() => {
    if (viewMode !== 'inquiries') return;
    setInquiriesLoading(true);
    const q = query(collection(db, 'fault_inquiries'), orderBy('createdAt', 'desc'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setInquiries(snap.docs.map((d) => ({ ...(d.data() as FaultInquiryItem), id: d.id })));
        setInquiriesLoading(false);
      },
      () => {
        setInquiriesLoading(false);
      }
    );
    return () => unsub();
  }, [viewMode]);

  // Listen to comments of the currently expanded inquiry
  useEffect(() => {
    if (!expandedInqId || viewMode !== 'inquiries') return;
    const q = query(
      collection(db, 'fault_inquiries', expandedInqId, 'comments'),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as FaultInquiryCommentItem), id: d.id }));
        setInqComments((prev) => ({ ...prev, [expandedInqId]: list }));
      },
      () => {
        // ignore offline listener errors
      }
    );
    return () => unsub();
  }, [expandedInqId, viewMode]);

  const handleSaveAiResultToFaults = (diag: AiFaultDiagnosis) => {
    const now = new Date().toISOString();
    const catMap: Record<Exclude<AcademyCategoryId, 'all'>, FaultCategoryId> = {
      breakers_panel: 'breakers_panel',
      lighting: 'lighting',
      sockets_switches: 'sockets_switches',
      ac_heaters: 'ac_split',
    };
    const newFault: ElectricalFaultItem = {
      id: `ai_saved_${Date.now()}`,
      name: diag.name,
      category: catMap[diag.category] ?? 'breakers_panel',
      severity: diag.severity,
      hasHazardBanner: diag.hasHazard || diag.severity === 'high',
      symptoms: diag.symptoms || diag.name,
      causes: diag.causes,
      inspectionSteps: diag.inspectionSteps,
      treatment: diag.treatment,
      tools: diag.tools,
      estimatedTime: '',
      preventionTip: diag.preventionTip,
      isCustom: true,
      createdAt: now,
      updatedAt: now,
    };
    onSaveCustomFault(newFault);
    setAiSavedToFaults(true);
    showToast('تمت إضافة العطل إلى قائمة الأعطال');
  };

  const handleSaveCardToNotes = (card: AcademyFaultCard, aiMeta?: AiFaultDiagnosis) => {
    if (!onSaveFaultToNotes) {
      showToast('قسم الملاحظات غير متاح حالياً');
      return;
    }
    const now = new Date().toISOString();
    const lines = [
      `القسم: ${ACADEMY_CATEGORY_LABELS[card.category]}`,
      `الخطورة: ${SEVERITY_DOT[card.severity].label}`,
      '',
      `1. سبب العطل: ${card.whyHappened}`,
      `2. الفحص الآمن: ${card.safeCheck}`,
      `3. متى تتوقف: ${card.callElectricianWhen}`,
    ];
    if (aiMeta?.treatment?.length) {
      lines.push('', `خطوات العلاج: ${aiMeta.treatment.join(' • ')}`);
    }
    if (aiMeta?.tools?.length) {
      lines.push(`الأدوات المطلوبة: ${aiMeta.tools.join('، ')}`);
    }
    const note: FieldNote = {
      id: `fault_note_${Date.now()}`,
      type: 'text',
      title: `عطل: ${card.titleAr}`,
      text: lines.join('\n'),
      color: card.severity === 'high' ? 'red' : card.severity === 'medium' ? 'yellow' : 'blue',
      tags: ['#أعطال', `#${ACADEMY_CATEGORY_LABELS[card.category].replace(/\s+/g, '_')}`],
      pinned: false,
      done: false,
      createdAt: now,
      updatedAt: now,
    };
    onSaveFaultToNotes(note);
    showToast('تم حفظ العطل في الملاحظات');
  };

  const handleSendAiChat = async (forcedText?: string) => {
    const text = (forcedText ?? chatInput).trim();
    if (!text || chatLoading) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setChatError('لا يوجد اتصال بالإنترنت حالياً.');
      return;
    }
    const userMsg: AiChatMsg = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    if (!forcedText) setChatInput('');
    setChatError(null);
    setChatLoading(true);
    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== 'ai_welcome')
        .map((m) => ({ role: m.role, text: m.text }));
      const res = await fetch(buildApiUrl('/api/ai-troubleshoot'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: apiMessages }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        solved?: boolean;
        followUpOptions?: string[];
        faultSummary?: Omit<AiFaultDiagnosis, 'id' | 'estimatedTime'>;
        error?: string;
      };
      if (!res.ok) {
        if (res.status === 404) {
          // Graceful fallback to /api/fault-ask when hitting an older published backend or APK origin
          const userTurns = apiMessages.filter((m) => m.role === 'user');
          const contextSummary = apiMessages
            .map((m) => `${m.role === 'user' ? 'المستخدم' : 'المساعد'}: ${m.text}`)
            .join('\n')
            .slice(-700);
          const fbRes = await fetch(buildApiUrl('/api/fault-ask'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ question: `${text}\n\nسياق المحادثة:\n${contextSummary}` }),
          });
          const fb = (await fbRes.json().catch(() => ({}))) as Partial<AiFaultDiagnosis> & {
            error?: string;
            category?: string;
            severity?: string;
          };
          if (!fbRes.ok) {
            setChatError(fb.error || 'تعذر التواصل مع المساعد الذكي حالياً.');
            return;
          }
          const causes = Array.isArray(fb.causes) ? fb.causes : [];
          const steps = Array.isArray(fb.inspectionSteps) ? fb.inspectionSteps : [];
          const treatment = Array.isArray(fb.treatment) ? fb.treatment : [];
          const solved =
            userTurns.length >= 2 ||
            /انحل|تم الحل|تمام|اشتغل|شكراً|شكرا/.test(text);
          const summary: Omit<AiFaultDiagnosis, 'id' | 'estimatedTime'> = {
            name: typeof fb.name === 'string' && fb.name.trim() ? fb.name.trim() : text.slice(0, 80),
            category: mapCategoryToAcademy(String(fb.category || 'breakers_panel')),
            severity: fb.severity === 'high' || fb.severity === 'low' ? fb.severity : 'medium',
            hasHazard: Boolean(fb.hasHazard) || fb.severity === 'high',
            symptoms: typeof fb.symptoms === 'string' && fb.symptoms.trim() ? fb.symptoms.trim() : text,
            causes,
            inspectionSteps: steps,
            treatment,
            tools: Array.isArray(fb.tools) ? fb.tools : [],
            preventionTip: typeof fb.preventionTip === 'string' ? fb.preventionTip : '',
          };
          const replyText = solved
            ? `${summary.hasHazard ? 'تنبيه سلامة: اطفئ القاطع الرئيسي قبل أي فحص.\n' : ''}التشخيص المرجّح: ${summary.name}.\n\nالحل المقترح:\n${(treatment.length ? treatment : steps).map((s, i) => `${i + 1}. ${s}`).join('\n')}`
            : `${summary.hasHazard ? 'تنبيه سلامة: افصل القاطع الرئيسي فوراً إذا كان هناك دخان أو رائحة حرق.\n' : ''}الاحتمال الأولي: ${summary.name}.\n\nحتى أضبط لك السبب بدقة، جاوبني على هذه الخطوة: ${steps[0] || 'هل يوجد أثر حرق أو رائحة شياط أو القاطع لا يرتفع أصلاً؟'}`;
          setChatMessages((prev) => [
            ...prev,
            {
              id: `a_${Date.now()}`,
              role: 'assistant',
              text: replyText,
              solved,
              followUpOptions: solved
                ? []
                : ['أكمل التشخيص وأعطني الحل', 'نعم، يوجد أثر حرق / رائحة', 'لا يرتفع القاطع أصلاً'],
              faultSummary: summary,
              savedToFaults: false,
            },
          ]);
          return;
        }
        setChatError(data.error || `تعذر التواصل مع المساعد الذكي (${res.status}).`);
        return;
      }
      setChatMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: data.reply || 'ممكن توضح أكثر تفاصيل العطل؟',
          solved: Boolean(data.solved),
          followUpOptions: Array.isArray(data.followUpOptions) ? data.followUpOptions : [],
          faultSummary: data.faultSummary,
          savedToFaults: false,
        },
      ]);
    } catch {
      setChatError('تعذر الاتصال بالخادم — تحقق من الإنترنت وحاول مجدداً.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleSaveChatSolutionToFaults = (msg: AiChatMsg) => {
    const fs = msg.faultSummary;
    const now = new Date().toISOString();
    const catMap: Record<Exclude<AcademyCategoryId, 'all'>, FaultCategoryId> = {
      breakers_panel: 'breakers_panel',
      lighting: 'lighting',
      sockets_switches: 'sockets_switches',
      ac_heaters: 'ac_split',
    };
    const firstUserText = chatMessages.find((m) => m.role === 'user')?.text || 'عطل من محادثة الذكاء';
    const mappedCat = mapCategoryToAcademy(String(fs?.category || 'breakers_panel'));
    const newFault: ElectricalFaultItem = {
      id: `ai_chat_fault_${Date.now()}`,
      name: (fs?.name || firstUserText.slice(0, 80)).trim(),
      category: catMap[mappedCat] ?? 'breakers_panel',
      severity: fs?.severity === 'high' || fs?.severity === 'low' ? fs.severity : 'medium',
      hasHazardBanner: Boolean(fs?.hasHazard) || fs?.severity === 'high',
      symptoms: fs?.symptoms || firstUserText,
      causes: fs?.causes?.length ? fs.causes : [],
      inspectionSteps: fs?.inspectionSteps?.length ? fs.inspectionSteps : [],
      treatment: fs?.treatment?.length ? fs.treatment : [msg.text],
      tools: fs?.tools?.length ? fs.tools : [],
      estimatedTime: '20–40 دقيقة',
      preventionTip: fs?.preventionTip || '',
      isCustom: true,
      createdAt: now,
      updatedAt: now,
    };
    onSaveCustomFault(newFault);
    setChatMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, savedToFaults: true } : m))
    );
    showToast('تمت إضافة العطل وحله إلى قسم الأعطال ✓');
  };

  const handleCreateInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) {
      showToast('سجّل الدخول أولاً لطرح استفسار');
      return;
    }
    const cleanText = inqText.trim();
    if (cleanText.length < 3) {
      showToast('اكتب استفسارك (3 أحرف على الأقل)');
      return;
    }
    setInqSubmitting(true);
    try {
      const id = `inq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const safeRole: UserRole =
        userRole === 'company' || userRole === 'homeowner' ? userRole : 'electrician';
      const item: FaultInquiryItem = {
        id,
        authorUid: user.uid,
        authorName: (userDisplayName || user.displayName || user.email?.split('@')[0] || 'مستخدم')
          .trim()
          .slice(0, 80) || 'مستخدم',
        authorRole: safeRole,
        category: 'breakers_panel',
        title: cleanText.slice(0, 140),
        body: cleanText.slice(0, 1200),
        createdAt: Date.now(),
      };
      await setDoc(doc(db, 'fault_inquiries', id), item);
      setInqText('');
      setShowAddInquiry(false);
      setExpandedInqId(id);
      showToast('تم نشر استفسارك بنجاح ✓');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'permission-denied') {
        showToast(
          user.emailVerified
            ? 'تعذر النشر: قواعد الاستفسارات غير منشورة بعد في لوحة Firebase'
            : 'تم رفض صلاحية النشر — تأكد من تسجيل الدخول بحساب موثّق أو نشر القواعد في Firebase'
        );
      } else if (code === 'unauthenticated') {
        showToast('انتهت جلسة الدخول — سجّل الدخول مجدداً لنشر استفسارك');
      } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
        showToast('لا يوجد اتصال بالإنترنت حالياً');
      } else {
        showToast('تعذر نشر الاستفسار حالياً — حاول مرة أخرى بعد قليل');
      }
    } finally {
      setInqSubmitting(false);
    }
  };

  const handlePostComment = async (inquiryId: string) => {
    const user = auth.currentUser;
    if (!user) {
      showToast('سجّل الدخول أولاً لإضافة تعليق');
      return;
    }
    const text = commentDraft.trim();
    if (text.length < 2) {
      showToast('اكتب ردك أولاً');
      return;
    }
    setCommentSubmitting(true);
    try {
      const id = `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const item: FaultInquiryCommentItem = {
        id,
        inquiryId,
        authorUid: user.uid,
        authorName: (userDisplayName || user.displayName || user.email?.split('@')[0] || 'كهربائي').trim().slice(0, 80),
        authorRole: userRole,
        text: text.slice(0, 1000),
        createdAt: Date.now(),
      };
      await setDoc(doc(db, 'fault_inquiries', inquiryId, 'comments', id), item);
      setCommentDraft('');
      showToast('تمت إضافة تعليقك');
    } catch {
      showToast('تعذر نشر التعليق — تحقق من الاتصال');
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleDeleteInquiry = async (inq: FaultInquiryItem) => {
    try {
      await deleteDoc(doc(db, 'fault_inquiries', inq.id));
      if (expandedInqId === inq.id) setExpandedInqId(null);
      showToast('تم حذف الاستفسار');
    } catch {
      showToast('لا تملك صلاحية حذف هذا الاستفسار');
    }
  };

  const handleDeleteComment = async (inquiryId: string, commentId: string) => {
    try {
      await deleteDoc(doc(db, 'fault_inquiries', inquiryId, 'comments', commentId));
      showToast('تم حذف التعليق');
    } catch {
      showToast('لا تملك صلاحية حذف هذا التعليق');
    }
  };

  useEffect(() => {
    if (!seedFromNote) return;
    setDraftName(seedFromNote.title?.trim() || 'عطل جديد من ملاحظة');
    setDraftSymptoms(seedFromNote.text?.trim() || '');
    setDraftCauses('');
    setDraftSafeCheck('');
    setDraftPrevention('');
    setDraftCategory('breakers_panel');
    setDraftSeverity('medium');
    setShowAddFaultModal(true);
    onClearSeedFromNote();
  }, [seedFromNote, onClearSeedFromNote]);

  useEffect(() => {
    saveHomeMemory(memory);
  }, [memory]);

  useEffect(() => {
    saveClientLinks(clientLinks);
  }, [clientLinks]);

  const showToast = (msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => setStatusToast((c) => (c === msg ? null : c)), 2600);
  };

  const availableCustomers = useMemo(() => {
    const names = new Set<string>();
    for (const p of savedProjects) {
      if (p.customerName && p.customerName.trim()) {
        names.add(p.customerName.trim());
      }
    }
    try {
      const rawClients = localStorage.getItem('electrician_workshop_clients_v1');
      if (rawClients) {
        const parsed = JSON.parse(rawClients);
        if (Array.isArray(parsed)) {
          for (const c of parsed) {
            if (typeof c?.name === 'string' && c.name.trim()) names.add(c.name.trim());
          }
        }
      }
    } catch {
      // ignore
    }
    for (const val of Object.values(clientLinks)) {
      if (val && val.trim()) names.add(val.trim());
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [savedProjects, clientLinks]);

  const customFaultMap = useMemo(() => {
    const m = new Map<string, ElectricalFaultItem>();
    for (const f of customFaults) m.set(f.id, f);
    return m;
  }, [customFaults]);

  const allCards = useMemo<AcademyFaultCard[]>(() => {
    const customCards = customFaults.map(mapCustomFaultToAcademy);
    return [...customCards, ...ACADEMY_FAULTS];
  }, [customFaults]);

  const handleOpenAddFault = () => {
    setDraftName('');
    setDraftCategory(
      category === 'lighting'
        ? 'lighting'
        : category === 'sockets_switches'
        ? 'sockets_switches'
        : category === 'ac_heaters'
        ? 'ac_split'
        : 'breakers_panel'
    );
    setDraftSeverity('medium');
    setDraftSymptoms('');
    setDraftCauses('');
    setDraftSafeCheck('');
    setDraftPrevention('');
    setShowAddFaultModal(true);
  };

  const handleSubmitCustomFault = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim();
    if (!cleanName) {
      showToast('اكتب اسم العطل أولاً');
      return;
    }
    const now = new Date().toISOString();
    const newFault: ElectricalFaultItem = {
      id: `custom_fault_${Date.now()}`,
      name: cleanName,
      category: draftCategory,
      severity: draftSeverity,
      hasHazardBanner: draftSeverity === 'high',
      symptoms: draftSymptoms.trim() || cleanName,
      causes: draftCauses
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      inspectionSteps: draftSafeCheck
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      treatment: [],
      tools: [],
      estimatedTime: '20–40 دقيقة',
      preventionTip: draftPrevention.trim(),
      isCustom: true,
      createdAt: now,
      updatedAt: now,
    };
    onSaveCustomFault(newFault);
    setShowAddFaultModal(false);
    setViewMode('list');
    setCategory('all');
    setExpandedId(newFault.id);
    showToast('تمت إضافة العطل بنجاح');
  };

  const memoryMap = useMemo(() => {
    const m = new Map<string, HomeMemoryEntry>();
    for (const item of memory) m.set(item.faultId, item);
    return m;
  }, [memory]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allCards.filter((card) => {
      if (category !== 'all' && card.category !== category) return false;
      if (q && !`${card.titleAr} ${card.whyHappened}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allCards, category, search]);

  const toggleExpand = (id: string) => {
    setLinkingFaultId(null);
    setCustomClientName('');
    setExpandedId((prev) => {
      const next = prev === id ? null : id;
      if (next) onLogOccurrence(next);
      return next;
    });
  };

  const toggleHomeMemory = (card: AcademyFaultCard) => {
    setMemory((prev) => {
      const exists = prev.some((e) => e.faultId === card.id);
      if (exists) {
        showToast('تمت الإزالة من ذاكرة المنزل');
        return prev.filter((e) => e.faultId !== card.id);
      }
      showToast('تم الحفظ في ذاكرة المنزل');
      return [
        {
          faultId: card.id,
          titleAr: card.titleAr,
          category: card.category,
          severity: card.severity,
          savedAt: Date.now(),
          whyHappened: card.whyHappened,
          safeCheck: card.safeCheck,
          callElectricianWhen: card.callElectricianWhen,
        },
        ...prev,
      ];
    });
  };

  const removeFromMemory = (faultId: string) => {
    setMemory((prev) => prev.filter((e) => e.faultId !== faultId));
    showToast('تم الحذف من ذاكرة المنزل');
  };

  const handleSetClientLink = (faultId: string, customerName: string) => {
    const clean = customerName.trim();
    setClientLinks((prev) => {
      const next = { ...prev };
      if (!clean) {
        delete next[faultId];
        showToast('تم إلغاء ربط الزبون');
      } else {
        next[faultId] = clean;
        showToast(`تم ربط العطل بالزبون: ${clean}`);
      }
      return next;
    });
    setLinkingFaultId(null);
    setCustomClientName('');
  };

  const handleAskAi = async () => {
    const q = search.trim();
    if (q.length < 3) {
      setAiError('اكتب وصف العطل (3 أحرف على الأقل) للبحث بالذكاء الاصطناعي.');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setAiError('لا يوجد اتصال بالإنترنت حالياً.');
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch(buildApiUrl('/api/fault-ask'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<AiFaultDiagnosis> & {
        error?: string;
        category?: string;
        severity?: string;
      };
      if (!res.ok) {
        setAiError(data.error || `تعذر تشخيص العطل الآن (${res.status}).`);
        return;
      }
      const diag: AiFaultDiagnosis = {
        id: `ai_fault_${Date.now()}`,
        name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : q,
        category: mapCategoryToAcademy(String(data.category || 'breakers_panel')),
        severity: data.severity === 'high' || data.severity === 'low' ? data.severity : 'medium',
        hasHazard: Boolean(data.hasHazard) || data.severity === 'high',
        symptoms: typeof data.symptoms === 'string' ? data.symptoms : q,
        causes: Array.isArray(data.causes) ? data.causes : [],
        inspectionSteps: Array.isArray(data.inspectionSteps) ? data.inspectionSteps : [],
        treatment: Array.isArray(data.treatment) ? data.treatment : [],
        tools: Array.isArray(data.tools) ? data.tools : [],
        estimatedTime: typeof data.estimatedTime === 'string' ? data.estimatedTime : '20–40 دقيقة',
        preventionTip: typeof data.preventionTip === 'string' ? data.preventionTip : '',
      };
      setAiResult(diag);
      setAiSavedToFaults(false);
      setAiExpanded(true);
      setViewMode('list');
    } catch {
      setAiError('تعذر الاتصال بالخادم — تحقق من الإنترنت وحاول مجدداً.');
    } finally {
      setAiLoading(false);
    }
  };

  const formatDate = (ts: number) =>
    new Date(ts).toLocaleDateString('ar-IQ', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

  const renderCardActions = (card: AcademyFaultCard) => {
    const isSaved = memoryMap.has(card.id);
    const linkedCustomer = clientLinks[card.id] || '';
    const isLinkingThis = linkingFaultId === card.id;

    return (
      <div className="pt-3 border-t border-slate-200 dark:border-zinc-800/80 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {isHomeowner ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleHomeMemory(card);
              }}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                isSaved
                  ? 'bg-rose-600 border-rose-500 text-white'
                  : 'bg-white dark:bg-[#000000] border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-white hover:border-rose-400'
              }`}
            >
              {isSaved ? (
                <>
                  <BookmarkCheck className="w-4 h-4" />
                  <span>محفوظ في ذاكرة المنزل</span>
                </>
              ) : (
                <>
                  <Bookmark className="w-4 h-4" />
                  <span>حفظ في ذاكرة المنزل</span>
                </>
              )}
            </button>
          ) : (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLinkingFaultId((prev) => (prev === card.id ? null : card.id));
                  setCustomClientName(linkedCustomer);
                }}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                  linkedCustomer
                    ? 'bg-cyan-50 dark:bg-cyan-600/20 border-cyan-400 dark:border-cyan-500/60 text-cyan-700 dark:text-cyan-300'
                    : 'bg-white dark:bg-[#000000] border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-white hover:border-cyan-400'
                }`}
              >
                {linkedCustomer ? (
                  <>
                    <UserCheck className="w-4 h-4" />
                    <span>مرتبط: {linkedCustomer}</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>ربط بزبون</span>
                  </>
                )}
              </button>

              {linkedCustomer && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSetClientLink(card.id, '');
                  }}
                  title="إلغاء الربط"
                  aria-label="إلغاء الربط"
                  className="p-2 rounded-xl bg-slate-100 dark:bg-[#121215] border border-slate-300 dark:border-zinc-700/80 text-slate-700 dark:text-white hover:bg-rose-600 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {onSaveFaultToNotes && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSaveCardToNotes(card, aiResult && aiResult.id === card.id ? aiResult : undefined);
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-500/50 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-xs font-extrabold cursor-pointer transition-colors shrink-0"
            >
              <StickyNote className="w-3.5 h-3.5" />
              <span>إضافة للملاحظات</span>
            </button>
          )}

          {customFaultMap.has(card.id) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const orig = customFaultMap.get(card.id);
                if (orig) {
                  onDeleteCustomFault(orig);
                  setExpandedId(null);
                  showToast('تم حذف العطل المضاف');
                }
              }}
              title="حذف العطل"
              aria-label="حذف العطل"
              className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#121215] border border-slate-300 dark:border-zinc-700/80 hover:bg-red-600 hover:text-white text-slate-700 dark:text-white flex items-center justify-center cursor-pointer shrink-0 mr-auto"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Inline Client Link Picker for Electricians */}
        {!isHomeowner && isLinkingThis && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#08080a] border border-slate-200 dark:border-zinc-800 rounded-2xl p-3 space-y-2"
          >
            <CustomerPickerDropdown
              customers={availableCustomers}
              value={linkedCustomer}
              allowCustomNew={true}
              accentClass="cyan"
              onChange={(val, mode) => {
                if (mode === 'custom') return;
                handleSetClientLink(card.id, val);
              }}
            />
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={customClientName}
                onChange={(e) => setCustomClientName(e.target.value)}
                placeholder="أو اكتب اسم زبون جديد..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="button"
                onClick={() => handleSetClientLink(card.id, customClientName)}
                className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold cursor-pointer shrink-0"
              >
                ربط
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderExpandedBody = (card: AcademyFaultCard, aiMeta?: AiFaultDiagnosis) => (
    <div className="px-4 pb-4 pt-2 border-t border-slate-200 dark:border-zinc-800/80 space-y-3.5 bg-slate-50 dark:bg-[#0a0a0c] rounded-b-2xl">
      <section className="space-y-1">
        <h3 className="text-xs font-extrabold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>1. ليش صار؟</span>
        </h3>
        <p className="text-[13px] text-slate-700 dark:text-zinc-200 leading-7 font-medium">{card.whyHappened}</p>
      </section>

      <section className="space-y-1 border-t border-slate-200 dark:border-zinc-800/70 pt-3">
        <h3 className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
          <Wrench className="w-3.5 h-3.5" />
          <span>2. فحص آمن يمكنك فعله</span>
        </h3>
        <p className="text-[13px] text-slate-700 dark:text-zinc-200 leading-7 font-medium">{card.safeCheck}</p>
      </section>

      <section className="space-y-1 border-t border-slate-200 dark:border-zinc-800/70 pt-3">
        <h3 className="text-xs font-extrabold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>3. متى تتوقف وتصيح كهربائي؟</span>
        </h3>
        <p className="text-[13px] text-rose-800 dark:text-rose-100 leading-7 font-medium">
          {card.callElectricianWhen}
        </p>
      </section>

      {aiMeta && (
        <section className="space-y-2.5 border-t border-slate-200 dark:border-zinc-800/70 pt-3 text-xs">
          {aiMeta.treatment.length > 0 && (
            <div className="space-y-1">
              <div className="font-extrabold text-cyan-700 dark:text-cyan-400">خطوات العلاج المقترحة:</div>
              <ul className="list-disc pr-4 space-y-0.5 text-slate-700 dark:text-zinc-300 font-medium leading-6">
                {aiMeta.treatment.map((t, idx) => (
                  <li key={idx}>{t}</li>
                ))}
              </ul>
            </div>
          )}
          {aiMeta.tools.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-600 dark:text-zinc-400">
              <span className="px-2 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
                الأدوات: {aiMeta.tools.join('، ')}
              </span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={aiSavedToFaults}
              onClick={() => handleSaveAiResultToFaults(aiMeta)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                aiSavedToFaults
                  ? 'bg-emerald-600 text-white opacity-90 cursor-default'
                  : 'bg-red-600 hover:bg-red-500 text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{aiSavedToFaults ? 'تمت الإضافة إلى الأعطال' : 'إضافة إلى الأعطال'}</span>
            </button>
          </div>
        </section>
      )}

      {renderCardActions(card)}
    </div>
  );

  return (
    <div
      className="flex-1 min-h-0 flex flex-col bg-[#f4f6fa] dark:bg-[#000000] text-slate-900 dark:text-zinc-100 overflow-hidden transition-colors duration-300"
      style={{ fontFamily: "'Cairo', sans-serif" }}
      dir="rtl"
    >
      {/* Top minimalist header + AI Search + Role-aware Home Memory tab */}
      <div className="shrink-0 border-b border-slate-200 dark:border-zinc-800/90 bg-white dark:bg-[#070709] px-3 sm:px-5 pt-3 pb-2.5 space-y-2.5 transition-colors duration-300">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {/* Add Fault Plus Button (Section Color: Red) */}
            <button
              type="button"
              onClick={handleOpenAddFault}
              title="إضافة عطل جديد"
              aria-label="إضافة عطل جديد"
              className="w-8 h-8 rounded-xl bg-red-600 hover:bg-red-500 border border-red-500 text-white flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
            >
              <Plus className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0e0e11] border border-slate-200 dark:border-zinc-800 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                  viewMode === 'list' ? 'bg-red-600 text-white' : 'text-slate-600 dark:text-white/80 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                الأعطال
              </button>
              <button
                type="button"
                onClick={() => setViewMode('inquiries')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                  viewMode === 'inquiries' ? 'bg-red-600 text-white' : 'text-slate-600 dark:text-white/80 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <MessageCircleQuestion className="w-3.5 h-3.5" />
                <span>الاستفسارات</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('ai_chat')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                  viewMode === 'ai_chat' ? 'bg-red-600 text-white' : 'text-slate-600 dark:text-white/80 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>الذكاء الاصطناعي</span>
              </button>
              {isHomeowner && (
                <button
                  type="button"
                  onClick={() => setViewMode('memory')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                    viewMode === 'memory' ? 'bg-red-600 text-white' : 'text-slate-600 dark:text-white/80 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>ذاكرة المنزل</span>
                  {memory.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/20 text-[10px]">
                      {memory.length}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>

          {viewMode === 'inquiries' && (
            <button
              type="button"
              onClick={() => setShowAddInquiry(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>طرح استفسار</span>
            </button>
          )}

          {viewMode === 'list' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAskAi();
              }}
              className="flex items-center gap-1.5 flex-1 min-w-[200px] max-w-md"
            >
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-400 dark:text-white/80 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    if (aiError) setAiError(null);
                  }}
                  placeholder="ابحث أو اكتب العطل للذكاء الاصطناعي..."
                  className="w-full pr-9 pl-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0e0e11] border border-slate-200 dark:border-zinc-800 text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-red-500/70"
                />
              </div>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleAskAi()}
                title="بحث وتشخيص بالذكاء الاصطناعي"
                aria-label="بحث وتشخيص بالذكاء الاصطناعي"
                className="shrink-0 w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#121215] hover:bg-slate-200 dark:hover:bg-[#1e1e24] border border-slate-300 dark:border-zinc-700/80 disabled:opacity-50 text-slate-800 dark:text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                {aiLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
              </button>
            </form>
          )}
        </div>

        {/* AI Error Feedback */}
        {aiError && viewMode === 'list' && (
          <div className="max-w-3xl mx-auto px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/40 text-xs font-bold text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2">
            <span>{aiError}</span>
            <button
              type="button"
              onClick={() => setAiError(null)}
              className="text-rose-500 hover:text-rose-700 dark:text-rose-300 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Horizontal Category Filter Pills */}
        {viewMode === 'list' && (
          <div className="max-w-3xl mx-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {ACADEMY_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                    active
                      ? 'bg-rose-500 border-rose-400 text-white'
                      : 'bg-slate-50 dark:bg-[#0e0e11] border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-white/80 hover:border-slate-400 dark:hover:border-zinc-600'
                  }`}
                >
                  {cat.labelAr}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Scrollable body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-3">
        <div className="max-w-3xl mx-auto space-y-2 pb-16">
          {/* AI Diagnosis Result Card (Inline Expandable) */}
          {viewMode === 'list' && aiResult && (() => {
            const aiCard = aiDiagnosisToCard(aiResult);
            const sev = SEVERITY_DOT[aiCard.severity];
            return (
              <div className="rounded-2xl border border-rose-400/70 dark:border-rose-500/60 bg-white dark:bg-[#0e0e11] overflow-hidden shadow-lg">
                <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => setAiExpanded((e) => !e)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-right cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {aiCard.titleAr}
                      </div>
                      <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-300 flex items-center gap-1.5 mt-0.5">
                        <span className={`w-2 h-2 rounded-full ${sev.dot}`} />
                        <span>تشخيص بالذكاء الاصطناعي · {ACADEMY_CATEGORY_LABELS[aiCard.category]}</span>
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAiExpanded((e) => !e)}
                      aria-label={aiExpanded ? 'طي التفاصيل' : 'توسيع التفاصيل'}
                      className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-white flex items-center justify-center cursor-pointer"
                    >
                      {aiExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiResult(null)}
                      aria-label="إغلاق نتيجة الذكاء"
                      className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {aiExpanded && renderExpandedBody(aiCard, aiResult)}
              </div>
            );
          })()}

          {viewMode === 'ai_chat' ? (
            <div className="flex flex-col gap-3 min-h-[60vh]">
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-white">
                  <Sparkles className="w-4 h-4 text-red-500" />
                  <span>محادثة تشخيص الأعطال الذكي</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowChatHistory((s) => !s)}
                    title={`سجل المحادثات (${chatThreads.length})`}
                    aria-label="سجل المحادثات"
                    className={`relative w-8 h-8 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                      showChatHistory
                        ? 'bg-red-600 border-red-500 text-white'
                        : 'bg-white dark:bg-[#121215] border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200'
                    }`}
                  >
                    <History className="w-4 h-4" />
                    {chatThreads.length > 0 && (
                      <span className="absolute -top-1 -left-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold flex items-center justify-center">
                        {chatThreads.length}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={startNewChatThread}
                    title="محادثة جديدة"
                    aria-label="محادثة جديدة"
                    className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {showChatHistory && (
                <div className="rounded-2xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-800 p-2.5 space-y-1.5 max-h-56 overflow-y-auto">
                  <div className="text-[11px] font-extrabold text-slate-500 dark:text-zinc-400 px-1">
                    سجل المحادثات المحفوظة ({chatThreads.length})
                  </div>
                  {chatThreads.length === 0 ? (
                    <div className="text-xs font-bold text-slate-400 text-center py-4">
                      لا توجد محادثات محفوظة بعد.
                    </div>
                  ) : (
                    chatThreads.map((t) => {
                      const isCurrent = t.id === activeThreadId;
                      return (
                        <div
                          key={t.id}
                          className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border ${
                            isCurrent
                              ? 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-700/60'
                              : 'bg-slate-50 dark:bg-[#0a0a0c] border-slate-200 dark:border-zinc-800'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => openSavedChatThread(t)}
                            className="flex-1 min-w-0 text-right cursor-pointer"
                          >
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {t.title}
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400">
                              {t.messages.filter((m) => m.role === 'user').length} رسالة ·{' '}
                              {new Date(t.updatedAt).toLocaleDateString('ar-IQ')}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteSavedChatThread(t.id)}
                            title="حذف المحادثة"
                            aria-label="حذف المحادثة"
                            className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-950/40 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              <div className="space-y-2.5 pb-4">
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col gap-2 ${
                      msg.role === 'user' ? 'items-start' : 'items-end'
                    }`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-line font-semibold shadow-xs ${
                        msg.role === 'user'
                          ? 'bg-red-600 text-white'
                          : 'bg-white dark:bg-[#0e0e11] border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100'
                      }`}
                    >
                      {msg.text}

                      {msg.solved && msg.faultSummary && (
                        <div className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-zinc-800 space-y-1.5 text-xs">
                          <div className="font-extrabold text-emerald-700 dark:text-emerald-400">
                            تم الوصول إلى الحل: {msg.faultSummary.name}
                          </div>
                          {msg.faultSummary.treatment.length > 0 && (
                            <ul className="list-disc pr-4 space-y-0.5 text-slate-700 dark:text-zinc-300">
                              {msg.faultSummary.treatment.map((t, i) => (
                                <li key={i}>{t}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>

                    {msg.role === 'assistant' && !msg.solved && msg.followUpOptions && msg.followUpOptions.length > 0 && (
                      <div className="flex flex-wrap justify-end gap-1.5 max-w-[90%]">
                        {msg.followUpOptions.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            disabled={chatLoading}
                            onClick={() => void handleSendAiChat(opt)}
                            className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#121215] border border-red-300 dark:border-red-500/40 text-red-700 dark:text-red-300 text-xs font-bold hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer disabled:opacity-50"
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    )}

                    {msg.role === 'assistant' && msg.solved && (
                      <button
                        type="button"
                        disabled={msg.savedToFaults}
                        onClick={() => handleSaveChatSolutionToFaults(msg)}
                        className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer shadow-xs ${
                          msg.savedToFaults
                            ? 'bg-emerald-600 text-white cursor-default'
                            : 'bg-red-600 hover:bg-red-500 text-white'
                        }`}
                      >
                        <Plus className="w-4 h-4" />
                        <span>
                          {msg.savedToFaults
                            ? 'تمت إضافة العطل وحله إلى قسم الأعطال ✓'
                            : 'إضافة العطل وحله إلى قسم الأعطال'}
                        </span>
                      </button>
                    )}
                  </div>
                ))}

                {chatLoading && (
                  <div className="flex justify-end">
                    <div className="px-3.5 py-2 rounded-2xl bg-white dark:bg-[#0e0e11] border border-slate-200 dark:border-zinc-800 text-xs font-bold text-slate-500 flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-red-500" />
                      <span>جاري التفكير وكتابة السؤال التالي...</span>
                    </div>
                  </div>
                )}

                {chatError && (
                  <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-700/50 text-xs font-bold text-rose-700 dark:text-rose-200">
                    {chatError}
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendAiChat();
                }}
                className="sticky bottom-0 flex items-center gap-2 pt-2 pb-1 bg-[#f4f6fa] dark:bg-[#000000]"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="اكتب وصف العطل أو إجابتك..."
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0e0e11] border border-slate-300 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-red-500"
                />
                <button
                  type="submit"
                  disabled={chatLoading || !chatInput.trim()}
                  className="w-10 h-10 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="إرسال"
                >
                  {chatLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </form>
            </div>
          ) : viewMode === 'inquiries' ? (
            inquiriesLoading ? (
              <div className="bg-white dark:bg-[#0e0e11] border border-slate-200 dark:border-zinc-800 rounded-2xl p-10 text-center text-xs font-bold text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-red-500" />
                جاري تحميل الاستفسارات...
              </div>
            ) : inquiries.length === 0 ? (
              <div className="bg-white dark:bg-[#0e0e11] border border-dashed border-slate-300 dark:border-zinc-700 rounded-2xl p-10 text-center space-y-3">
                <MessageCircleQuestion className="w-8 h-8 text-slate-400 dark:text-zinc-500 mx-auto" />
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">لا توجد استفسارات حالياً</p>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  اطرح سؤالك حول أي عطل كهربائي وسيجيبك الكهربائيون عبر التعليقات.
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddInquiry(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>أضف أول استفسار</span>
                </button>
              </div>
            ) : (
              inquiries.map((inq) => {
                const isOpen = expandedInqId === inq.id;
                const comments = inqComments[inq.id] || [];
                const roleBadge = ROLE_BADGE_MAP[inq.authorRole] ?? ROLE_BADGE_MAP.homeowner;
                const canDelete = auth.currentUser?.uid === inq.authorUid;
                return (
                  <div
                    key={inq.id}
                    className={`rounded-2xl border bg-white dark:bg-[#0e0e11] overflow-hidden transition-colors shadow-xs dark:shadow-none ${
                      isOpen ? 'border-red-500/70' : 'border-slate-200 dark:border-zinc-800 hover:border-red-400/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCommentDraft('');
                        setExpandedInqId((prev) => (prev === inq.id ? null : inq.id));
                      }}
                      className="w-full flex items-start justify-between gap-3 px-4 py-3.5 text-right cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                          {inq.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                          <span>{inq.authorName}</span>
                          <span className={`px-1.5 py-0.2 rounded-md border text-[10px] font-extrabold ${roleBadge.cls}`}>
                            {roleBadge.label}
                          </span>
                          <span>·</span>
                          <span>{ACADEMY_CATEGORY_LABELS[inq.category]}</span>
                          <span>·</span>
                          <span>{formatDate(inq.createdAt)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                        {comments.length > 0 && (
                          <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-zinc-900 text-[10.5px] font-extrabold text-slate-700 dark:text-zinc-300">
                            {comments.length} رد
                          </span>
                        )}
                        <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 flex items-center justify-center">
                          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </span>
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-4 pt-2 border-t border-slate-200 dark:border-zinc-800/80 bg-slate-50 dark:bg-[#0a0a0c] space-y-3">
                        <p className="text-[13px] text-slate-800 dark:text-zinc-200 leading-7 whitespace-pre-line font-medium">
                          {inq.body}
                        </p>

                        {canDelete && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => void handleDeleteInquiry(inq)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-[11px] font-extrabold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف الاستفسار</span>
                            </button>
                          </div>
                        )}

                        <div className="border-t border-slate-200 dark:border-zinc-800 pt-3 space-y-2">
                          <div className="text-xs font-extrabold text-slate-700 dark:text-zinc-300">
                            تعليقات وإجابات الكهربائيين ({comments.length})
                          </div>

                          {comments.length === 0 ? (
                            <p className="text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">
                              لا توجد ردود بعد. شارك بخبرتك وساعد صاحب الاستفسار.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {comments.map((cmt) => {
                                const cRole = ROLE_BADGE_MAP[cmt.authorRole] ?? ROLE_BADGE_MAP.homeowner;
                                const canDelCmt = auth.currentUser?.uid === cmt.authorUid;
                                return (
                                  <div
                                    key={cmt.id}
                                    className="rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-800 p-2.5 space-y-1"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-zinc-200">
                                        <span>{cmt.authorName}</span>
                                        <span className={`px-1.5 py-0.2 rounded border text-[9.5px] font-extrabold ${cRole.cls}`}>
                                          {cRole.label}
                                        </span>
                                        <span className="text-[10px] text-slate-400">{formatDate(cmt.createdAt)}</span>
                                      </div>
                                      {canDelCmt && (
                                        <button
                                          type="button"
                                          onClick={() => void handleDeleteComment(inq.id, cmt.id)}
                                          className="text-rose-500 hover:text-rose-600 cursor-pointer"
                                          aria-label="حذف التعليق"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                    <p className="text-xs text-slate-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line font-medium">
                                      {cmt.text}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <div className="flex items-center gap-1.5 pt-1">
                            <input
                              type="text"
                              value={commentDraft}
                              onChange={(e) => setCommentDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  void handlePostComment(inq.id);
                                }
                              }}
                              placeholder={auth.currentUser ? 'اكتب إجابتك أو نصيحتك هنا...' : 'سجّل الدخول للرد على الاستفسار...'}
                              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-red-500"
                            />
                            <button
                              type="button"
                              disabled={commentSubmitting}
                              onClick={() => void handlePostComment(inq.id)}
                              className="shrink-0 w-9 h-9 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white flex items-center justify-center cursor-pointer"
                              aria-label="إرسال التعليق"
                            >
                              {commentSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )
          ) : viewMode === 'memory' && isHomeowner ? (
            memory.length === 0 ? (
              <div className="bg-white dark:bg-[#0e0e11] border border-dashed border-slate-300 dark:border-zinc-700 rounded-2xl p-10 text-center space-y-2">
                <Bookmark className="w-7 h-7 text-slate-400 dark:text-zinc-500 mx-auto" />
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">ذاكرة المنزل فارغة حالياً</p>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  وسّع أي عطل واضغط «حفظ في ذاكرة المنزل» لتسجيله والرجوع إليه مستقبلاً.
                </p>
              </div>
            ) : (
              memory.map((entry) => {
                const sev = SEVERITY_DOT[entry.severity];
                const fullCard =
                  allCards.find((c) => c.id === entry.faultId) ??
                  (entry.whyHappened
                    ? {
                        id: entry.faultId,
                        titleAr: entry.titleAr,
                        category: entry.category,
                        severity: entry.severity,
                        whyHappened: entry.whyHappened,
                        safeCheck: entry.safeCheck || '',
                        callElectricianWhen: entry.callElectricianWhen || '',
                      }
                    : null);
                const isOpen = expandedId === entry.faultId;
                return (
                  <div
                    key={entry.faultId}
                    className={`rounded-2xl border bg-white dark:bg-[#0e0e11] overflow-hidden transition-colors shadow-xs dark:shadow-none ${
                      isOpen ? 'border-rose-500/70' : 'border-slate-200 dark:border-zinc-800 hover:border-rose-400 dark:hover:border-rose-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => toggleExpand(entry.faultId)}
                        className="flex-1 min-w-0 flex items-center gap-3 text-right cursor-pointer"
                      >
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${sev.dot}`} />
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {entry.titleAr}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 flex items-center gap-2 mt-0.5">
                            <span>{ACADEMY_CATEGORY_LABELS[entry.category]}</span>
                            <span>·</span>
                            <span>{formatDate(entry.savedAt)}</span>
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {fullCard && (
                          <button
                            type="button"
                            onClick={() => toggleExpand(entry.faultId)}
                            aria-label={isOpen ? 'طي التفاصيل' : 'توسيع التفاصيل'}
                            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                          >
                            {isOpen ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeFromMemory(entry.faultId)}
                          aria-label="حذف من ذاكرة المنزل"
                          className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-200 dark:hover:bg-rose-500/25 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {isOpen && fullCard && renderExpandedBody(fullCard)}
                  </div>
                );
              })
            )
          ) : filteredCards.length === 0 ? (
            <div className="bg-white dark:bg-[#0e0e11] border border-slate-200 dark:border-zinc-800 rounded-2xl p-8 text-center space-y-3">
              <p className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                لا توجد أعطال مطابقة محلياً. جرّب التشخيص بالذكاء الاصطناعي.
              </p>
              {search.trim().length >= 3 && (
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void handleAskAi()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  {aiLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>تشخيص «{search.trim().slice(0, 30)}» بالذكاء الاصطناعي</span>
                </button>
              )}
            </div>
          ) : (
            filteredCards.map((card) => {
              const sev = SEVERITY_DOT[card.severity];
              const isSaved = memoryMap.has(card.id);
              const linkedCustomer = clientLinks[card.id];
              const isOpen = expandedId === card.id;
              return (
                <div
                  key={card.id}
                  className={`rounded-2xl border bg-white dark:bg-[#0e0e11] overflow-hidden transition-colors shadow-xs dark:shadow-none ${
                    isOpen ? 'border-rose-500/70' : 'border-slate-200 dark:border-zinc-800 hover:border-rose-400 dark:hover:border-rose-500/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleExpand(card.id)}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-right cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${sev.dot}`} />
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {card.titleAr}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span>{ACADEMY_CATEGORY_LABELS[card.category]}</span>
                          {!isHomeowner && linkedCustomer && (
                            <span className="text-cyan-600 dark:text-cyan-400">· {linkedCustomer}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isHomeowner && isSaved && (
                        <BookmarkCheck
                          className="w-4 h-4 text-rose-500 dark:text-rose-400"
                          aria-label="محفوظ في ذاكرة المنزل"
                        />
                      )}
                      {!isHomeowner && linkedCustomer && (
                        <UserCheck className="w-4 h-4 text-cyan-600 dark:text-cyan-400" aria-label="مرتبط بزبون" />
                      )}
                      <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 flex items-center justify-center">
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                    </div>
                  </button>
                  {isOpen && renderExpandedBody(card)}
                </div>
              );
            })
          )}
        </div>
      </div>

      {showAddFaultModal && (
        <div
          onClick={() => setShowAddFaultModal(false)}
          className="fixed inset-0 z-[130] bg-black/60 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitCustomFault}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0c0c0f] border border-slate-200 dark:border-zinc-700 shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-zinc-800">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-red-500" />
                <span>إضافة عطل جديد</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowAddFaultModal(false)}
                aria-label="إغلاق"
                className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-700 dark:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300">اسم العطل *</label>
              <input
                type="text"
                required
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="مثال: سقوط القاطع عند تشغيل السبلت"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300">القسم</label>
                <select
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value as FaultCategoryId)}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-red-500"
                >
                  <option value="breakers_panel">قواطع وبنل</option>
                  <option value="lighting">إنارة</option>
                  <option value="sockets_switches">مآخذ وجوزات</option>
                  <option value="ac_split">تكييف وسخانات</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300">درجة الخطورة</label>
                <select
                  value={draftSeverity}
                  onChange={(e) => setDraftSeverity(e.target.value as FaultSeverity)}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-red-500"
                >
                  <option value="low">بسيط</option>
                  <option value="medium">متوسط</option>
                  <option value="high">عالي الخطورة</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300">وصف العطل والأعراض</label>
              <textarea
                rows={2}
                value={draftSymptoms}
                onChange={(e) => setDraftSymptoms(e.target.value)}
                placeholder="اشرح ماذا يحدث عند ظهور العطل..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300">الأسباب المحتملة (سطر لكل سبب)</label>
              <textarea
                rows={2}
                value={draftCauses}
                onChange={(e) => setDraftCauses(e.target.value)}
                placeholder="حمل زائد&#10;رخاوة في السلك"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300">فحص آمن مقترح</label>
              <textarea
                rows={2}
                value={draftSafeCheck}
                onChange={(e) => setDraftSafeCheck(e.target.value)}
                placeholder="أطفئ القاطع وافحص التوصيلات الظاهرية..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300">متى تتوقف وتصيح كهربائي؟</label>
              <input
                type="text"
                value={draftPrevention}
                onChange={(e) => setDraftPrevention(e.target.value)}
                placeholder="عند شم رائحة حرق أو تكرار السقوط..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setShowAddFaultModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#121215] border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-white text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
              >
                حفظ العطل
              </button>
            </div>
          </form>
        </div>
      )}

      {showAddInquiry && (
        <div
          onClick={() => setShowAddInquiry(false)}
          className="fixed inset-0 z-[135] bg-black/60 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateInquiry}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0c0c0f] border border-slate-200 dark:border-zinc-700 shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-zinc-800">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <MessageCircleQuestion className="w-4 h-4 text-red-500" />
                <span>طرح استفسار حول عطل</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowAddInquiry(false)}
                aria-label="إغلاق"
                className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-700 dark:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!auth.currentUser && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 p-2.5 text-xs font-bold text-amber-800 dark:text-amber-200">
                يجب تسجيل الدخول بحسابك أولاً لنشر استفسار أو إضافة تعليق.
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300">
                اكتب استفسارك *
              </label>
              <textarea
                rows={4}
                required
                autoFocus
                value={inqText}
                onChange={(e) => setInqText(e.target.value)}
                placeholder="مثال: لماذا يسقط قاطع السخان بعد 5 دقائق من التشغيل؟"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setShowAddInquiry(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#121215] border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-white text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={inqSubmitting}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
              >
                {inqSubmitting ? 'جاري النشر...' : 'نشر الاستفسار'}
              </button>
            </div>
          </form>
        </div>
      )}

      {statusToast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[120] max-w-[90vw] text-center px-4 py-2 rounded-2xl bg-slate-900 dark:bg-zinc-900 border border-slate-700 dark:border-zinc-700 text-white text-xs font-extrabold shadow-2xl">
          {statusToast}
        </div>
      )}
    </div>
  );
};
