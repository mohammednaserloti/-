import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Clock,
  FolderKanban,
  RotateCcw,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { SavedProjectMeta } from '../utils/projectStore';
import { SECTION_NAMES_AR } from '../utils/projectStore';
import {
  clearAllTrash,
  getRemainingDays,
  isExpiringSoon,
  loadTrashRetentionDays,
  purgeExpiredTrash,
  removeTrashEntries,
  saveTrashRetentionDays,
  StagedTrashEntry,
  TRASH_ITEM_TYPE_LABELS,
  TRASH_UPDATED_EVENT,
  TrashItemType,
  TrashRetentionDays,
} from '../utils/trashStaging';
import type { FieldNote } from '../types/notes';
import type { ElectricalFaultItem } from '../types/faults';
import {
  clearAllTrashedClientPhotos,
  deleteClientPhotosPermanently,
  purgeExpiredTrashedClientPhotos,
} from '../utils/clientPhotosDb';

export type TrashFilterId = 'all' | TrashItemType;

interface RecycleBinModalProps {
  initialFilter?: TrashFilterId;
  savedProjects: SavedProjectMeta[];
  onRestoreEntry: (
    entry: StagedTrashEntry,
    replacementProject?: { id?: string; name?: string }
  ) => void;
  onClose: () => void;
}

const FILTER_TABS: { id: TrashFilterId; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'note', label: 'الملاحظات' },
  { id: 'fault', label: 'الأعطال' },
  { id: 'project', label: 'المشاريع' },
  { id: 'inventory_item', label: 'جرد المواد' },
  { id: 'client_photo', label: 'صور الزبائن' },
];

const RETENTION_OPTIONS: { days: TrashRetentionDays; label: string }[] = [
  { days: 7, label: '7 أيام' },
  { days: 30, label: '30 يوماً' },
  { days: 90, label: '90 يوماً' },
];

export const RecycleBinModal: React.FC<RecycleBinModalProps> = ({
  initialFilter = 'all',
  savedProjects,
  onRestoreEntry,
  onClose,
}) => {
  const [entries, setEntries] = useState<StagedTrashEntry[]>(() => purgeExpiredTrash());
  const [retentionDays, setRetentionDays] = useState<TrashRetentionDays>(() =>
    loadTrashRetentionDays()
  );
  const [filter, setFilter] = useState<TrashFilterId>(initialFilter);
  const [searchQuery, setSearchQuery] = useState('');

  // Multi-select
  const [multiSelect, setMultiSelect] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Confirmations
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[] | null>(null);
  const [emptyStep, setEmptyStep] = useState<0 | 1 | 2>(0);

  // Replacement project prompt when original project is missing
  const [restoreProjectPrompt, setRestoreProjectPrompt] = useState<{
    entry: StagedTrashEntry;
    originalName: string;
  } | null>(null);
  const [chosenProjectId, setChosenProjectId] = useState<string>('__none__');

  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  useEffect(() => {
    void purgeExpiredTrashedClientPhotos(retentionDays);
    const sync = () => setEntries(purgeExpiredTrash());
    window.addEventListener(TRASH_UPDATED_EVENT, sync);
    return () => window.removeEventListener(TRASH_UPDATED_EVENT, sync);
  }, [retentionDays]);

  const expiringSoonCount = useMemo(
    () => entries.filter((e) => isExpiringSoon(e.deletedAt, retentionDays)).length,
    [entries, retentionDays]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      if (filter !== 'all' && e.itemType !== filter) return false;
      if (q) {
        const hay = [
          e.itemName,
          TRASH_ITEM_TYPE_LABELS[e.itemType],
          SECTION_NAMES_AR[e.sourceSection] ?? '',
          e.locationLabel ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entries, filter, searchQuery]);

  const handleChangeRetention = (days: TrashRetentionDays) => {
    saveTrashRetentionDays(days);
    setRetentionDays(days);
    setEntries(purgeExpiredTrash(days));
    void purgeExpiredTrashedClientPhotos(days);
    showToast(`تم ضبط مدة الاحتفاظ على ${days} يوماً`);
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    const visibleIds = filteredEntries.map((e) => e.id);
    const allSelected = visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...visibleIds])));
    }
  };

  const checkNeedsReplacementProject = (entry: StagedTrashEntry): string | null => {
    if (entry.itemType === 'note') {
      const note = entry.payload as FieldNote;
      if (note?.projectId || note?.projectName) {
        const exists = savedProjects.some(
          (p) =>
            (note.projectId && p.id === note.projectId) ||
            (note.projectName && p.nameAr === note.projectName)
        );
        if (!exists) return note.projectName || 'مشروع محذوف';
      }
    } else if (entry.itemType === 'fault') {
      const fault = entry.payload as ElectricalFaultItem;
      if (fault?.projectName) {
        const exists = savedProjects.some((p) => p.nameAr === fault.projectName);
        if (!exists) return fault.projectName;
      }
    }
    return null;
  };

  const handleClickRestoreSingle = (entry: StagedTrashEntry) => {
    const missingProject = checkNeedsReplacementProject(entry);
    if (missingProject) {
      setChosenProjectId('__none__');
      setRestoreProjectPrompt({ entry, originalName: missingProject });
      return;
    }
    onRestoreEntry(entry);
    showToast(`تم استرجاع «${entry.itemName}»`);
  };

  const handleConfirmReplacementRestore = () => {
    if (!restoreProjectPrompt) return;
    if (chosenProjectId === '__none__') {
      onRestoreEntry(restoreProjectPrompt.entry, { id: undefined, name: undefined });
    } else {
      const target = savedProjects.find((p) => p.id === chosenProjectId);
      onRestoreEntry(restoreProjectPrompt.entry, {
        id: target?.id,
        name: target?.nameAr,
      });
    }
    showToast(`تم استرجاع «${restoreProjectPrompt.entry.itemName}»`);
    setRestoreProjectPrompt(null);
  };

  const handleBulkRestore = () => {
    const targets = entries.filter((e) => selectedIds.includes(e.id));
    targets.forEach((entry) => {
      const missing = checkNeedsReplacementProject(entry);
      if (missing) {
        onRestoreEntry(entry, { id: undefined, name: undefined });
      } else {
        onRestoreEntry(entry);
      }
    });
    showToast(`تم استرجاع ${targets.length} عناصر`);
    setSelectedIds([]);
    setMultiSelect(false);
  };

  const handleConfirmPermanentDelete = () => {
    if (!confirmDeleteIds || confirmDeleteIds.length === 0) return;
    const photoIds = entries
      .filter((e) => confirmDeleteIds.includes(e.id) && e.itemType === 'client_photo')
      .map((e) => e.originalId);
    removeTrashEntries(confirmDeleteIds);
    if (photoIds.length > 0) {
      void deleteClientPhotosPermanently(photoIds);
    }
    setSelectedIds((prev) => prev.filter((id) => !confirmDeleteIds.includes(id)));
    showToast(
      confirmDeleteIds.length === 1
        ? 'تم الحذف النهائي'
        : `تم حذف ${confirmDeleteIds.length} عناصر نهائياً`
    );
    setConfirmDeleteIds(null);
    if (multiSelect && selectedIds.length === confirmDeleteIds.length) {
      setMultiSelect(false);
    }
  };

  const handleEmptyDoubleConfirm = () => {
    if (emptyStep === 0) {
      setEmptyStep(1);
    } else if (emptyStep === 1) {
      setEmptyStep(2);
    } else {
      clearAllTrash();
      void clearAllTrashedClientPhotos();
      setSelectedIds([]);
      setMultiSelect(false);
      setEmptyStep(0);
      showToast('تم تفريغ سلة المحذوفات بالكامل');
    }
  };

  const formatDeletedDate = (ts: number) => {
    try {
      return new Date(ts).toLocaleString('ar-IQ', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 print:hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90dvh] bg-[#eef5ff] dark:bg-[#181c22] border border-blue-200 dark:border-[#303947] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <header className="shrink-0 bg-white dark:bg-[#222831] border-b border-blue-200/80 dark:border-[#303947] px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <Trash2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                سلة المحذوفات ({entries.length})
              </h2>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                تُحفظ العناصر تلقائياً لمدة {retentionDays} يوماً قبل المسح النهائي
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق سلة المحذوفات"
            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Expiring Soon Warning Banner (<= 3 days) */}
        {expiringSoonCount > 0 && (
          <div className="shrink-0 bg-amber-500 text-slate-950 px-4 py-2 text-xs font-extrabold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              تنبيه: يوجد {expiringSoonCount} {expiringSoonCount === 1 ? 'عنصر' : 'عناصر'} سيمسح
              نهائياً خلال 3 أيام أو أقل.
            </span>
          </div>
        )}

        {/* Controls: Search + Retention + Multi-select / Empty */}
        <div className="shrink-0 bg-[#f4f8ff] dark:bg-[#1c222b] border-b border-blue-200/70 dark:border-[#2c3442] p-3 space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-xl px-3 h-9">
              <Search className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث داخل المحذوفات..."
                className="flex-1 bg-transparent text-xs font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-0.5 text-slate-400 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {entries.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMultiSelect((m) => !m);
                  setSelectedIds([]);
                }}
                className={`h-9 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer ${
                  multiSelect
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>تحديد</span>
              </button>
            )}

            {entries.length > 0 && (
              <button
                type="button"
                onClick={handleEmptyDoubleConfirm}
                className="h-9 px-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>تفريغ</span>
              </button>
            )}
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {FILTER_TABS.map((tab) => {
              const count =
                tab.id === 'all'
                  ? entries.length
                  : entries.filter((e) => e.itemType === tab.id).length;
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                    active
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-white dark:bg-[#222831] border-blue-200/80 dark:border-[#303947] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>

          {/* Retention selector */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
              مدة الاحتفاظ بالمحذوفات:
            </span>
            <div className="flex items-center gap-1">
              {RETENTION_OPTIONS.map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => handleChangeRetention(opt.days)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    retentionDays === opt.days
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-white dark:bg-[#222831] border-blue-200/80 dark:border-[#303947] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Bulk action strip when multi-selecting */}
          {multiSelect && filteredEntries.length > 0 && (
            <div className="flex items-center justify-between gap-2 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 rounded-xl px-2.5 py-2">
              <button
                type="button"
                onClick={toggleSelectAllFiltered}
                className="text-xs font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>تحديد الكل ({selectedIds.length})</span>
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={handleBulkRestore}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                >
                  استرجاع المحدد
                </button>
                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={() => setConfirmDeleteIds(selectedIds)}
                  className="px-2.5 py-1.5 rounded-lg bg-red-600 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                >
                  حذف نهائي
                </button>
              </div>
            </div>
          )}
        </div>

        {/* List Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
          {filteredEntries.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-slate-400 flex items-center justify-center">
                <Trash2 className="w-6 h-6" />
              </div>
              <p className="font-display text-sm font-extrabold text-slate-700 dark:text-slate-200">
                سلة المحذوفات فارغة
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                أي ملاحظة أو عطل أو مشروع أو مادة جرد أو صورة زبون تحذفها ستظهر هنا للاسترجاع.
              </p>
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const daysLeft = getRemainingDays(entry.deletedAt, retentionDays);
              const urgent = daysLeft <= 3;
              const isSelected = selectedIds.includes(entry.id);

              return (
                <div
                  key={entry.id}
                  onClick={() => multiSelect && toggleSelectId(entry.id)}
                  className={`bg-white dark:bg-[#222831] border rounded-2xl p-3 flex items-start justify-between gap-2.5 shadow-xs ${
                    urgent
                      ? 'border-amber-400 dark:border-amber-600'
                      : 'border-blue-200/80 dark:border-[#303947]'
                  } ${multiSelect ? 'cursor-pointer' : ''}`}
                >
                  {multiSelect && (
                    <span className="mt-0.5 text-blue-600 dark:text-blue-400 shrink-0">
                      {isSelected ? (
                        <CheckSquare className="w-5 h-5" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-400" />
                      )}
                    </span>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-display text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {entry.itemName}
                      </span>
                      <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 px-1.5 py-0.5 rounded">
                        {TRASH_ITEM_TYPE_LABELS[entry.itemType]}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <span>{SECTION_NAMES_AR[entry.sourceSection]}</span>
                      {entry.locationLabel && (
                        <>
                          <span>·</span>
                          <span>{entry.locationLabel}</span>
                        </>
                      )}
                      <span>·</span>
                      <span className="font-mono-tech">{formatDeletedDate(entry.deletedAt)}</span>
                    </div>

                    <div
                      className={`inline-flex items-center gap-1 text-[11px] font-extrabold ${
                        urgent
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      <span>
                        {daysLeft <= 0
                          ? 'يُحذف نهائياً اليوم'
                          : `متبقي ${daysLeft} ${daysLeft === 1 ? 'يوم' : daysLeft === 2 ? 'يومان' : 'أيام'}`}
                      </span>
                    </div>
                  </div>

                  {!multiSelect && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleClickRestoreSingle(entry)}
                        title="استرجاع"
                        className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">استرجاع</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteIds([entry.id])}
                        title="حذف نهائي"
                        className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-600 dark:text-red-400 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Toast inside modal */}
        {toast && (
          <div className="mx-3 mb-3 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold text-center">
            {toast}
          </div>
        )}
      </div>

      {/* Single / Bulk Permanent Delete Confirm */}
      {confirmDeleteIds && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setConfirmDeleteIds(null);
          }}
          className="fixed inset-0 z-[60] bg-slate-950/70 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-white dark:bg-[#222831] border border-red-300 dark:border-red-800 rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              حذف نهائي لا يمكن التراجع عنه؟
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              سيتم مسح {confirmDeleteIds.length === 1 ? 'هذا العنصر' : `${confirmDeleteIds.length} عناصر`} نهائياً من الجهاز.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmPermanentDelete}
                className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
              >
                حذف نهائي
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteIds(null)}
                className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Double Confirmation for Empty Bin */}
      {emptyStep > 0 && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setEmptyStep(0);
          }}
          className="fixed inset-0 z-[60] bg-slate-950/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-white dark:bg-[#222831] border border-red-400 dark:border-red-700 rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="font-display text-sm font-extrabold">
                {emptyStep === 1 ? 'تفريغ سلة المحذوفات؟ (1/2)' : 'التأكيد النهائي لتفريغ السلة (2/2)'}
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {emptyStep === 1
                ? `هل تريد بالتأكيد حذف جميع العناصر (${entries.length}) نهائياً؟`
                : 'هذه آخر خطوة: بعد الضغط هنا لن يمكن استرجاع أي عنصر من السلة أبداً.'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleEmptyDoubleConfirm}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
              >
                {emptyStep === 1 ? 'متابعة للتأكيد النهائي' : 'نعم، امسح الكل نهائياً'}
              </button>
              <button
                type="button"
                onClick={() => setEmptyStep(0)}
                className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Replacement Project Prompt when original project was deleted */}
      {restoreProjectPrompt && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setRestoreProjectPrompt(null);
          }}
          className="fixed inset-0 z-[60] bg-slate-950/70 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center gap-2 text-blue-700 dark:text-blue-400">
              <FolderKanban className="w-5 h-5 shrink-0" />
              <h3 className="font-display text-sm font-extrabold">المشروع الأصلي غير موجود</h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              كان «{restoreProjectPrompt.entry.itemName}» مرتبطاً بمشروع «
              {restoreProjectPrompt.originalName}» لكنه غير موجود حالياً. اختر مشروعاً بديلاً أو
              استرجعه بدون ربط:
            </p>
            <div className="space-y-1 max-h-40 overflow-y-auto">
              <button
                type="button"
                onClick={() => setChosenProjectId('__none__')}
                className={`w-full text-right px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                  chosenProjectId === '__none__'
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200/70 dark:border-[#303947] text-slate-700 dark:text-slate-200'
                }`}
              >
                استرجاع بدون ربط بمشروع
              </button>
              {savedProjects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setChosenProjectId(p.id)}
                  className={`w-full text-right px-3 py-2 rounded-xl border text-xs font-bold truncate cursor-pointer ${
                    chosenProjectId === p.id
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200/70 dark:border-[#303947] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {p.nameAr}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmReplacementRestore}
                className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                استرجاع الآن
              </button>
              <button
                type="button"
                onClick={() => setRestoreProjectPrompt(null)}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
