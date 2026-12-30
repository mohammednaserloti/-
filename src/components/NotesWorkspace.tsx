import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Circle,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Filter,
  FolderKanban,
  Gauge,
  Image as ImageIcon,
  MapPin,
  PackagePlus,
  Pin,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  FieldNote,
  NoteColorId,
  NoteTemplate,
  NoteType,
} from '../types/notes';
import {
  NOTE_COLOR_META,
  NOTE_TEMPLATES,
  NOTE_TYPE_LABELS,
} from '../types/notes';
import { getBrandingFooterText } from '../config/branding';
import {
  exportNotesToPdf,
  formatNoteShareText,
  shareTextViaWhatsAppOrSystem,
  transferNoteChecklistToInventory,
} from '../utils/notesFaultsStore';
import {
  loadAllSavedCustomerNames,
  normalizeCustomerKey,
  type SavedProjectMeta,
} from '../utils/projectStore';
import { useSubBackHandler } from '../utils/subBackRegistry';

interface NotesWorkspaceProps {
  notes: FieldNote[];
  savedProjects: SavedProjectMeta[];
  onSaveNote: (note: FieldNote) => void;
  onDeleteNote: (note: FieldNote) => void;
  onOpenQuickAdd: (template?: NoteTemplate | null) => void;
  onEditNote: (note: FieldNote) => void;
  onConvertToFault: (note: FieldNote) => void;
  trashCount?: number;
  onOpenTrash?: () => void;
}

const COLOR_OPTIONS: NoteColorId[] = ['red', 'yellow', 'green', 'blue'];
const TYPE_OPTIONS: NoteType[] = ['text', 'checklist', 'measurement', 'photo'];

export const NotesWorkspace: React.FC<NotesWorkspaceProps> = ({
  notes,
  savedProjects,
  onSaveNote,
  onDeleteNote,
  onOpenQuickAdd,
  onEditNote,
  onConvertToFault,
  trashCount = 0,
  onOpenTrash,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilterDrawer, setShowFilterDrawer] = useState(false);
  const [showTemplatesMenu, setShowTemplatesMenu] = useState(false);
  const [showDone, setShowDone] = useState(true);
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);

  // Filters
  const [filterColor, setFilterColor] = useState<NoteColorId | 'all'>('all');
  const [filterType, setFilterType] = useState<NoteType | 'all'>('all');
  const [filterProject, setFilterProject] = useState<string>('all');
  const [filterClient, setFilterClient] = useState<string>('all');
  const [filterDate, setFilterDate] = useState<string>('');

  // Quick Link-to-Client modal (no note duplication)
  const [linkingNote, setLinkingNote] = useState<FieldNote | null>(null);
  const [clientLinkSearch, setClientLinkSearch] = useState('');

  // Confirm delete modal
  const [confirmDeleteNote, setConfirmDeleteNote] = useState<FieldNote | null>(null);

  // Zoomed photo modal
  const [zoomPhoto, setZoomPhoto] = useState<{ src: string; caption?: string } | null>(null);

  // Inline feedback toast
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  useSubBackHandler(Boolean(linkingNote), () => setLinkingNote(null));
  useSubBackHandler(Boolean(confirmDeleteNote), () => setConfirmDeleteNote(null));
  useSubBackHandler(Boolean(zoomPhoto), () => setZoomPhoto(null));
  useSubBackHandler(showFilterDrawer, () => setShowFilterDrawer(false));

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => setFeedbackMsg((cur) => (cur === msg ? null : cur)), 2500);
  };

  const uniqueProjects = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of savedProjects) {
      map.set(p.id, p.nameAr);
    }
    for (const n of notes) {
      if (n.projectId && n.projectName) {
        map.set(n.projectId, n.projectName);
      } else if (n.projectName) {
        map.set(n.projectName, n.projectName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [savedProjects, notes]);

  const savedClients = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of loadAllSavedCustomerNames(savedProjects)) {
      const k = normalizeCustomerKey(c);
      if (k && !map.has(k)) map.set(k, c);
    }
    for (const n of notes) {
      const raw = n.clientName?.trim();
      if (!raw) continue;
      const k = normalizeCustomerKey(raw);
      if (k && !map.has(k)) map.set(k, raw);
    }
    return Array.from(map.entries()).map(([key, name]) => ({ key, name }));
  }, [savedProjects, notes]);

  const activeFiltersCount = useMemo(() => {
    let c = 0;
    if (filterColor !== 'all') c++;
    if (filterType !== 'all') c++;
    if (filterProject !== 'all') c++;
    if (filterClient !== 'all') c++;
    if (filterDate) c++;
    return c;
  }, [filterColor, filterType, filterProject, filterClient, filterDate]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...notes]
      .filter((n) => {
        if (!showDone && n.done) return false;
        if (filterColor !== 'all' && n.color !== filterColor) return false;
        if (filterType !== 'all' && n.type !== filterType) return false;
        if (filterProject !== 'all') {
          if (n.projectId !== filterProject && n.projectName !== filterProject) {
            return false;
          }
        }
        if (filterClient !== 'all') {
          const noteClientKey = normalizeCustomerKey(n.clientName || n.projectName || '');
          if (noteClientKey !== filterClient) return false;
        }
        if (filterDate) {
          const noteDay = (n.createdAt || '').slice(0, 10);
          if (noteDay !== filterDate) return false;
        }
        if (q) {
          const haystack = [
            n.title ?? '',
            n.text ?? '',
            n.clientName ?? '',
            n.projectName ?? '',
            n.location ?? '',
            ...(n.tags ?? []),
            ...(n.checklist?.map((c) => c.text) ?? []),
            n.measurement?.pointName ?? '',
            n.measurement?.value ?? '',
            n.imageCaption ?? '',
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [notes, showDone, filterColor, filterType, filterProject, filterClient, filterDate, searchQuery]);

  const doneCount = useMemo(() => notes.filter((n) => n.done).length, [notes]);
  const pinnedCount = useMemo(() => notes.filter((n) => n.pinned).length, [notes]);

  const handleTogglePin = (note: FieldNote) => {
    onSaveNote({
      ...note,
      pinned: !note.pinned,
      updatedAt: new Date().toISOString(),
    });
    showToast(note.pinned ? 'تم إلغاء تثبيت الملاحظة' : 'تم تثبيت الملاحظة بالأعلى');
  };

  const handleToggleDone = (note: FieldNote) => {
    onSaveNote({
      ...note,
      done: !note.done,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleChecklistItem = (note: FieldNote, itemId: string) => {
    if (!note.checklist) return;
    const nextList = note.checklist.map((item) =>
      item.id === itemId ? { ...item, done: !item.done } : item
    );
    const allDone = nextList.length > 0 && nextList.every((i) => i.done);
    onSaveNote({
      ...note,
      checklist: nextList,
      done: allDone ? true : note.done,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleTransferToInventory = (note: FieldNote) => {
    const added = transferNoteChecklistToInventory(note);
    if (added > 0) {
      showToast(`تم نقل ${added} مادة غير مكتملة إلى قائمة المطلوب بجرد المواد`);
    } else {
      showToast('كل المواد منجزة بالفعل أو القائمة فارغة');
    }
  };

  const handleShareNote = async (note: FieldNote) => {
    const res = await shareTextViaWhatsAppOrSystem(
      note.title || NOTE_TYPE_LABELS[note.type],
      formatNoteShareText(note)
    );
    if (res === 'copied') showToast('تم نسخ نص الملاحظة للمشاركة');
  };

  const handleExportPdf = () => {
    exportNotesToPdf(
      filteredNotes,
      filterProject !== 'all'
        ? `ملاحظات مشروع: ${uniqueProjects.find((p) => p.id === filterProject)?.name ?? filterProject}`
        : 'تقرير الملاحظات الميدانية'
    );
    showToast(`تم تجهيز ملف PDF (${filteredNotes.length} ملاحظة)`);
  };

  const handleLinkNoteToClient = (note: FieldNote, clientName?: string) => {
    const clean = clientName?.trim() || undefined;
    const clearingLegacy =
      !clean &&
      !note.clientName?.trim() &&
      Boolean(note.projectName?.trim()) &&
      savedClients.some(
        (c) => c.key === normalizeCustomerKey(note.projectName || '')
      );
    onSaveNote({
      ...note,
      clientName: clean,
      projectName: clearingLegacy ? undefined : note.projectName,
      updatedAt: new Date().toISOString(),
    });
    setLinkingNote(null);
    setClientLinkSearch('');
    showToast(
      clean
        ? `تم ربط الملاحظة بالزبون «${clean}»`
        : 'تم إلغاء ربط الملاحظة بالزبون'
    );
  };

  const resetFilters = () => {
    setFilterColor('all');
    setFilterType('all');
    setFilterProject('all');
    setFilterClient('all');
    setFilterDate('');
    setSearchQuery('');
  };

  const renderTypeIcon = (type: NoteType) => {
    switch (type) {
      case 'checklist':
        return <CheckSquare className="w-3.5 h-3.5" />;
      case 'measurement':
        return <Gauge className="w-3.5 h-3.5" />;
      case 'photo':
        return <ImageIcon className="w-3.5 h-3.5" />;
      default:
        return <FileText className="w-3.5 h-3.5" />;
    }
  };

  const formatDateTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('ar-IQ', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso.slice(0, 10);
    }
  };

  return (
    <div
      className="relative flex-1 min-h-0 flex flex-col bg-[#eef5ff] dark:bg-[#000000] overflow-hidden"
      onClick={() => setShowTemplatesMenu(false)}
    >
      {/* Single-Row Compact Icon-Only Toolbar */}
      <div className="shrink-0 bg-[#f4f8ff] dark:bg-[#0a0a0c] border-b border-blue-200/70 dark:border-[#26262b] px-2.5 py-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {/* Add Note (Section Color: Amber) */}
        <button
          type="button"
          onClick={() => onOpenQuickAdd(null)}
          title="إضافة ملاحظة جديدة"
          aria-label="إضافة ملاحظة جديدة"
          className="h-8 w-8 rounded-xl bg-amber-600 hover:bg-amber-500 border border-amber-500 text-white flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
        >
          <Plus className="w-4 h-4" />
        </button>

        {/* Quick Templates Dropdown */}
        <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setShowTemplatesMenu((v) => !v)}
            title="قوالب جاهزة"
            aria-label="قوالب جاهزة"
            className={`h-8 w-8 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
              showTemplatesMenu
                ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
                : 'bg-white dark:bg-[#121215] border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]'
            }`}
          >
            <Sparkles className="w-4 h-4" />
          </button>

          {showTemplatesMenu && (
            <div className="absolute top-11 right-0 z-40 w-52 bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl shadow-xl p-1.5 space-y-1 animate-popover-in">
              {NOTE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setShowTemplatesMenu(false);
                    onOpenQuickAdd(tpl);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-[#f4f8ff] dark:hover:bg-[#0c0c0f] text-right text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${NOTE_COLOR_META[tpl.color].dotBg}`}
                  />
                  <span className="truncate">{tpl.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Filter Side Drawer Trigger */}
        <button
          type="button"
          onClick={() => setShowFilterDrawer(true)}
          title="تصفية وبحث متقدم"
          className={`relative h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
            activeFiltersCount > 0
              ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
              : 'bg-white dark:bg-[#121215] border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]'
          }`}
        >
          <Filter className="w-4 h-4" />
          {activeFiltersCount > 0 && (
            <span className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[10px] font-extrabold flex items-center justify-center">
              {activeFiltersCount}
            </span>
          )}
        </button>

        {/* Show / Hide Completed */}
        <button
          type="button"
          onClick={() => setShowDone((v) => !v)}
          title={showDone ? 'إخفاء الملاحظات المنجزة' : 'إظهار الملاحظات المنجزة'}
          aria-label={showDone ? 'إخفاء الملاحظات المنجزة' : 'إظهار الملاحظات المنجزة'}
          className={`h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
            !showDone
              ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
              : 'bg-white dark:bg-[#121215] border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]'
          }`}
        >
          {showDone ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </button>

        {/* Export PDF */}
        <button
          type="button"
          onClick={handleExportPdf}
          title="تصدير الملاحظات الظاهرة كملف PDF"
          aria-label="تصدير الملاحظات الظاهرة كملف PDF"
          className="h-8 w-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        >
          <Download className="w-4 h-4" />
        </button>

        {/* Compact Live Summary */}
        <div className="mr-auto text-[11px] font-bold text-slate-500 dark:text-slate-400 font-mono-tech tabular-nums shrink-0 pl-1">
          {filteredNotes.length} / {notes.length}
          {pinnedCount > 0 ? ` · مثبّت ${pinnedCount}` : ''}
          {doneCount > 0 ? ` · تم ${doneCount}` : ''}
        </div>
      </div>

      {/* Inline Search Bar */}
      <div className="shrink-0 px-3 pt-2.5 pb-1.5">
        <div className="flex items-center gap-2 bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-xl px-3 h-10 shadow-xs">
          <Search className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث داخل الملاحظات، الوسوم، المشاريع أو الموقع..."
            className="flex-1 bg-transparent text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Quick Color Filter Bar (flat single row) */}
        <div className="flex items-center gap-1.5 mt-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setFilterColor('all')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border shrink-0 cursor-pointer transition-colors ${
              filterColor === 'all'
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-white dark:bg-[#121215] border-blue-200/80 dark:border-[#26262b] text-slate-600 dark:text-slate-300'
            }`}
          >
            الكل
          </button>
          {COLOR_OPTIONS.map((c) => {
            const meta = NOTE_COLOR_META[c];
            const active = filterColor === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setFilterColor(active ? 'all' : c)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                  active
                    ? `${meta.cardTint} ${meta.borderTint} ${meta.textTint}`
                    : 'bg-white dark:bg-[#121215] border-blue-200/80 dark:border-[#26262b] text-slate-600 dark:text-slate-300'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${meta.dotBg}`} />
                <span>{meta.label}</span>
              </button>
            );
          })}
          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-2 py-1 text-[11px] font-bold text-red-600 dark:text-red-400 hover:underline shrink-0 cursor-pointer"
            >
              مسح التصفية
            </button>
          )}
        </div>
      </div>

      {/* Main Scrollable Notes List */}
      <main className="flex-1 min-h-0 overflow-y-auto px-3 pb-24 space-y-2.5 pt-1">
        {filteredNotes.length === 0 ? (
          <div className="mt-10 mx-auto max-w-sm bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-6 text-center space-y-3 shadow-xs">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                {notes.length === 0 ? 'ماكو ملاحظات بعد' : 'ماكو نتائج مطابقة'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {notes.length === 0
                  ? 'سجّل قياساتك، نواقص المواد، صور الموقع أو تذكيراتك بسرعة وبدون إنترنت.'
                  : 'جرّب تعديل كلمات البحث أو مسح الفلاتر الحالية.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => (notes.length === 0 ? onOpenQuickAdd(null) : resetFilters())}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
            >
              {notes.length === 0 ? 'إضافة أول ملاحظة' : 'مسح البحث والفلاتر'}
            </button>
          </div>
        ) : (
          filteredNotes.map((note) => {
            const cMeta = NOTE_COLOR_META[note.color];
            const isExpanded = expandedNoteId === note.id;
            const isOverdueReminder =
              Boolean(note.reminderAt) &&
              !note.done &&
              new Date(note.reminderAt!).getTime() <= Date.now();
            const pendingChecklistCount =
              note.checklist?.filter((i) => !i.done && i.text.trim()).length ?? 0;

            return (
              <article
                key={note.id}
                className={`rounded-2xl border transition-all overflow-hidden shadow-xs ${
                  note.done
                    ? 'bg-slate-50/90 dark:bg-[#0a0a0c]/80 border-slate-200 dark:border-[#26262b] opacity-80'
                    : `bg-white dark:bg-[#121215] ${cMeta.borderTint}`
                }`}
              >
                {/* Thin Top Color Accent Bar */}
                <div className={`h-1 w-full ${cMeta.dotBg}`} />

                {/* Compact Card Header: Title Only + Expand Icon + Delete Icon */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    setExpandedNoteId((prev) => (prev === note.id ? null : note.id))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setExpandedNoteId((prev) => (prev === note.id ? null : note.id));
                    }
                  }}
                  aria-expanded={isExpanded}
                  className="px-3.5 py-3 flex items-center justify-between gap-2 cursor-pointer select-none hover:bg-slate-50/80 dark:hover:bg-[#18181c] transition-colors"
                >
                  <h3
                    className={`font-display text-sm font-extrabold leading-snug truncate flex-1 min-w-0 ${
                      note.done
                        ? 'line-through text-slate-500 dark:text-slate-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {note.title?.trim() || NOTE_TYPE_LABELS[note.type]}
                  </h3>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedNoteId((prev) => (prev === note.id ? null : note.id));
                      }}
                      title={isExpanded ? 'إخفاء التفاصيل' : 'عرض التفاصيل'}
                      aria-label={isExpanded ? 'إخفاء التفاصيل' : 'عرض التفاصيل'}
                      className="w-8 h-8 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-100 dark:hover:bg-[#222228] text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteNote(note);
                      }}
                      title="حذف الملاحظة"
                      aria-label="حذف الملاحظة"
                      className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-600 dark:text-red-400 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Expanded Dropdown Details & Actions */}
                {isExpanded && (
                  <div className="px-3 pb-3 pt-2.5 space-y-2.5 border-t border-slate-100 dark:border-[#26262b]">
                    {/* Status / Meta / Pin Row */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => handleToggleDone(note)}
                          title={note.done ? 'إرجاع كقيد المتابعة' : 'تحديد كمنجزة'}
                          className={`shrink-0 cursor-pointer transition-colors ${
                            note.done
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400 hover:text-emerald-600'
                          }`}
                        >
                          {note.done ? (
                            <CheckCircle2 className="w-5 h-5" />
                          ) : (
                            <Circle className="w-5 h-5" />
                          )}
                        </button>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <span className={`inline-flex items-center gap-1 ${cMeta.textTint}`}>
                            {renderTypeIcon(note.type)}
                            {NOTE_TYPE_LABELS[note.type]}
                          </span>
                          <span>·</span>
                          <span>{cMeta.label}</span>
                          <span>·</span>
                          <span className="font-mono-tech">{formatDateTime(note.updatedAt)}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleTogglePin(note)}
                        title={note.pinned ? 'إلغاء التثبيت' : 'تثبيت بالأعلى'}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          note.pinned
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-[#0c0c0f]'
                        }`}
                      >
                        <Pin className={`w-4 h-4 ${note.pinned ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    {/* Body Text */}
                    {note.text.trim() && (
                      <p
                        className={`text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words ${
                          note.done
                            ? 'text-slate-500 dark:text-slate-400'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {note.text}
                      </p>
                    )}

                    {/* Checklist Items */}
                    {note.type === 'checklist' && note.checklist && note.checklist.length > 0 && (
                      <div className="bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-100 dark:border-[#26262b] rounded-xl p-2 space-y-1">
                        {note.checklist.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleToggleChecklistItem(note, item.id)}
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/70 dark:hover:bg-[#121215] text-right cursor-pointer transition-colors"
                          >
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                item.done
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'border-slate-400 dark:border-slate-500'
                              }`}
                            >
                              {item.done && <Check className="w-3 h-3" />}
                            </span>
                            <span
                              className={`text-xs font-semibold flex-1 break-words ${
                                item.done
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : 'text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              {item.text}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Measurement Block */}
                    {note.type === 'measurement' && note.measurement && (
                      <div className="flex items-center justify-between gap-3 bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/70 dark:border-[#26262b] rounded-xl px-3 py-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            نقطة القياس
                          </div>
                          <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
                            {note.measurement.pointName || 'نقطة فحص عامة'}
                          </div>
                        </div>
                        <div className="font-mono-tech tabular-nums text-base sm:text-lg font-extrabold text-blue-700 dark:text-blue-400 shrink-0" dir="ltr">
                          {note.measurement.value || '—'} {note.measurement.unit}
                        </div>
                      </div>
                    )}

                    {/* Photo Thumbnail */}
                    {note.imageDataUrl && (
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() =>
                            setZoomPhoto({
                              src: note.imageDataUrl!,
                              caption: note.imageCaption,
                            })
                          }
                          className="block w-full rounded-xl overflow-hidden border border-blue-200/80 dark:border-[#26262b] bg-slate-900/5 cursor-pointer"
                        >
                          <img
                            src={note.imageDataUrl}
                            alt={note.imageCaption || note.title || 'صورة ملاحظة'}
                            className="w-full max-h-56 object-cover"
                          />
                        </button>
                        {note.imageCaption && (
                          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 px-1">
                            {note.imageCaption}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Context Metadata (Client / Project / Location / Reminder / Tags) */}
                    {(note.clientName || note.projectName || note.location || note.reminderAt || note.tags.length > 0) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 pt-0.5">
                        {note.clientName && (
                          <button
                            type="button"
                            onClick={() => {
                              setClientLinkSearch('');
                              setLinkingNote(note);
                            }}
                            title="اضغط لتغيير أو إلغاء ربط الزبون"
                            className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-300 font-bold cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{note.clientName}</span>
                          </button>
                        )}
                        {note.projectName && note.projectName !== note.clientName && (
                          <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400">
                            <FolderKanban className="w-3.5 h-3.5" />
                            <span>{note.projectName}</span>
                          </span>
                        )}
                        {note.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span>{note.location}</span>
                          </span>
                        )}
                        {note.reminderAt && (
                          <span
                            className={`inline-flex items-center gap-1 font-mono-tech ${
                              isOverdueReminder
                                ? 'text-red-600 dark:text-red-400 font-bold'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            <Bell className="w-3.5 h-3.5" />
                            <span>{formatDateTime(note.reminderAt)}</span>
                          </span>
                        )}
                        {note.tags.map((tag) => (
                          <span
                            key={tag}
                            className="text-blue-600 dark:text-blue-400 font-bold"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Action Row */}
                    <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-100 dark:border-[#26262b] flex-wrap">
                      <div className="flex items-center gap-1.5">
                        {note.type === 'checklist' && (
                          <button
                            type="button"
                            onClick={() => handleTransferToInventory(note)}
                            title="نقل المواد غير المكتملة إلى جرد المواد"
                            className="h-8 px-2.5 rounded-lg bg-teal-50 dark:bg-teal-500/15 hover:bg-teal-100 dark:hover:bg-teal-500/25 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <PackagePlus className="w-3.5 h-3.5" />
                            <span>تحويل للجرد{pendingChecklistCount > 0 ? ` (${pendingChecklistCount})` : ''}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onConvertToFault(note)}
                          title="تحويل الملاحظة إلى سجل عطل كهربائي"
                          className="h-8 px-2.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>تحويل لعطل</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setClientLinkSearch('');
                            setLinkingNote(note);
                          }}
                          title={note.clientName ? `مرتبطة بالزبون: ${note.clientName}` : 'ربط الملاحظة بزبون محفوظ'}
                          aria-label="ربط بزبون محفوظ"
                          className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                            note.clientName
                              ? 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                              : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-indigo-100 dark:hover:bg-[#222228] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {note.clientName ? (
                            <UserCheck className="w-3.5 h-3.5" />
                          ) : (
                            <UserPlus className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShareNote(note)}
                          title="مشاركة عبر واتساب أو التطبيقات"
                          className="w-8 h-8 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-100 dark:hover:bg-[#222228] text-blue-700 dark:text-blue-400 flex items-center justify-center cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditNote(note)}
                          title="تعديل الملاحظة"
                          className="w-8 h-8 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-100 dark:hover:bg-[#222228] text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}

        {/* Official Footer */}
        <footer className="pt-4 pb-2 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
          {getBrandingFooterText()}
        </footer>
      </main>

      {/* Side Filter Drawer */}
      {showFilterDrawer && (
        <div
          onClick={() => setShowFilterDrawer(false)}
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex justify-start"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-[300px] max-w-[86vw] h-full bg-white dark:bg-[#121215] border-l border-blue-200 dark:border-[#26262b] shadow-2xl flex flex-col"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-blue-100 dark:border-[#26262b]">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Filter className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>تصفية الملاحظات</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowFilterDrawer(false)}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Type filter */}
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                  نوع الملاحظة
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilterType('all')}
                    className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      filterType === 'all'
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200/70 dark:border-[#26262b] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    الكل
                  </button>
                  {TYPE_OPTIONS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setFilterType(t)}
                      className={`py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer truncate ${
                        filterType === t
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200/70 dark:border-[#26262b] text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {NOTE_TYPE_LABELS[t]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Color filter */}
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                  الأهمية / اللون
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {COLOR_OPTIONS.map((c) => {
                    const meta = NOTE_COLOR_META[c];
                    const active = filterColor === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setFilterColor(active ? 'all' : c)}
                        className={`py-2 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer ${
                          active
                            ? `${meta.cardTint} ${meta.borderTint} ${meta.textTint}`
                            : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200/70 dark:border-[#26262b] text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${meta.dotBg}`} />
                        <span>{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Saved Client filter */}
              {savedClients.length > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                    الزبون المرتبط
                  </label>
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    <button
                      type="button"
                      onClick={() => setFilterClient('all')}
                      className={`w-full text-right px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        filterClient === 'all'
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200/70 dark:border-[#26262b] text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      جميع الزبائن
                    </button>
                    {savedClients.map((cl) => (
                      <button
                        key={cl.key}
                        type="button"
                        onClick={() => setFilterClient(cl.key)}
                        className={`w-full text-right px-3 py-2 rounded-xl border text-xs font-bold truncate cursor-pointer ${
                          filterClient === cl.key
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200/70 dark:border-[#26262b] text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {cl.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Project filter */}
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                  المشروع المرتبط
                </label>
                <div className="space-y-1 max-h-44 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => setFilterProject('all')}
                    className={`w-full text-right px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      filterProject === 'all'
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200/70 dark:border-[#26262b] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    جميع المشاريع
                  </button>
                  {uniqueProjects.map((proj) => (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => setFilterProject(proj.id)}
                      className={`w-full text-right px-3 py-2 rounded-xl border text-xs font-bold truncate cursor-pointer ${
                        filterProject === proj.id
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200/70 dark:border-[#26262b] text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {proj.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Date filter */}
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                  تاريخ معين
                </label>
                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-xs font-bold text-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="p-3 border-t border-blue-100 dark:border-[#26262b] flex items-center gap-2">
              <button
                type="button"
                onClick={resetFilters}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                مسح الكل
              </button>
              <button
                type="button"
                onClick={() => setShowFilterDrawer(false)}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
              >
                تطبيق ({filteredNotes.length})
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDeleteNote && (
        <div
          onClick={() => setConfirmDeleteNote(null)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              حذف الملاحظة؟
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              سيتم نقل «{confirmDeleteNote.title || NOTE_TYPE_LABELS[confirmDeleteNote.type]}» إلى
              المحذوفات المؤقتة مع إمكانية التراجع الآن.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onDeleteNote(confirmDeleteNote);
                  setConfirmDeleteNote(null);
                }}
                className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
              >
                حذف
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteNote(null)}
                className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Photo Lightbox */}
      {zoomPhoto && (
        <div
          onClick={() => setZoomPhoto(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 flex flex-col items-center justify-center p-4 gap-3"
        >
          <button
            type="button"
            onClick={() => setZoomPhoto(null)}
            className="self-end w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomPhoto.src}
            alt={zoomPhoto.caption || 'معاينة الصورة'}
            className="max-h-[78dvh] max-w-full rounded-xl object-contain"
          />
          {zoomPhoto.caption && (
            <p className="text-sm font-bold text-white text-center">{zoomPhoto.caption}</p>
          )}
        </div>
      )}

      {/* Link Note to Saved Client Modal */}
      {linkingNote && (
        <div
          onClick={() => setLinkingNote(null)}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>ربط الملاحظة بزبون محفوظ</span>
              </h3>
              <button
                type="button"
                onClick={() => setLinkingNote(null)}
                className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              الملاحظة تبقى بمكانها وتظهر تلقائياً بصفحة الزبون المختار بدون أي نسخ.
            </p>

            {savedClients.length > 0 && (
              <div className="flex items-center gap-2 bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] rounded-xl px-2.5 h-9">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={clientLinkSearch}
                  onChange={(e) => setClientLinkSearch(e.target.value)}
                  placeholder="ابحث باسم الزبون..."
                  className="flex-1 bg-transparent text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            )}

            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {linkingNote.clientName && (
                <button
                  type="button"
                  onClick={() => handleLinkNoteToClient(linkingNote, undefined)}
                  className="w-full text-right px-3 py-2 rounded-xl border border-red-200 dark:border-red-800/60 bg-red-50/70 dark:bg-red-950/30 text-xs font-bold text-red-700 dark:text-red-300 cursor-pointer"
                >
                  إلغاء الربط بـ «{linkingNote.clientName}»
                </button>
              )}
              {savedClients.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
                  ماكو أسماء زبائن محفوظة هسه — ضيف زبون من قسم «الزبائن» أولاً.
                </div>
              ) : (
                savedClients
                  .filter((cl) =>
                    clientLinkSearch.trim()
                      ? cl.name.toLowerCase().includes(clientLinkSearch.trim().toLowerCase())
                      : true
                  )
                  .map((cl) => {
                    const isLinked =
                      normalizeCustomerKey(linkingNote.clientName || '') === cl.key;
                    return (
                      <button
                        key={cl.key}
                        type="button"
                        onClick={() => handleLinkNoteToClient(linkingNote, cl.name)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                          isLinked
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] hover:border-indigo-500 text-slate-900 dark:text-white'
                        }`}
                      >
                        <span className="truncate">{cl.name}</span>
                        {isLinked && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inline Toast Feedback */}
      {feedbackMsg && (
        <div className="fixed bottom-[132px] left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold shadow-xl border border-slate-700 whitespace-nowrap">
          {feedbackMsg}
        </div>
      )}
    </div>
  );
};
