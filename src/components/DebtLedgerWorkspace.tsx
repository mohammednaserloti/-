import React, { useEffect, useMemo, useRef, useState } from 'react';
import { APP_NAME } from '../config/branding';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  Link2,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Star,
  Trash2,
  Undo2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  loadClientProfiles,
  loadSavedProjects,
  normalizeCustomerKey,
  saveClientProfiles,
  SavedProjectMeta,
} from '../utils/projectStore';
import { exportDebtLedgerToPdf, shareDebtLedgerPdf } from '../utils/exportHelpers';
import { useSubBackHandler } from '../utils/subBackRegistry';
import { CustomerPickerDropdown } from './CustomerPickerDropdown';
import { InlineCalcInput } from './InlineCalcInput';

export type DebtDirection = 'receivable' | 'payable'; // receivable = لي, payable = عليّ
export type DebtBillingMode = 'points' | 'lump_sum';

export interface DebtPaymentRecord {
  id: string;
  amount: number;
  date: string;
  note?: string;
}

export interface DebtEntry {
  id: string;
  direction: DebtDirection;
  personName: string;
  phone: string;
  projectOrReason: string;
  totalAmount: number;
  paidAmount: number;
  date: string;
  payments: DebtPaymentRecord[];
  billingMode?: DebtBillingMode;
  isFavorite?: boolean;
}

export interface DebtLedgerSavedPayload {
  entries: DebtEntry[];
}

interface DebtLedgerWorkspaceProps {
  externalSeed?: DebtLedgerSavedPayload | null;
  savedProjects?: SavedProjectMeta[];
  favoriteProjectIds?: string[];
  onToggleFavoriteProject?: (id: string) => void;
  onSelectSavedProject?: (proj: SavedProjectMeta) => void;
  onDeleteSavedProject?: (proj: SavedProjectMeta) => void;
  onStartNewProject?: () => void;
  onStateSnapshot?: (snap: DebtLedgerSavedPayload) => void;
}

const LEDGER_STORAGE_KEY = 'electrician_debt_ledger_v1';

const todayIso = () => new Date().toISOString().slice(0, 10);

const formatMoney = (n: number) => `${Math.round(n).toLocaleString('en-US')} د.ع`;

export const DebtLedgerWorkspace: React.FC<DebtLedgerWorkspaceProps> = ({
  externalSeed,
  onStateSnapshot,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [entries, setEntries] = useState<DebtEntry[]>(() => {
    if (externalSeed?.entries) return externalSeed.entries;
    try {
      const saved = localStorage.getItem(LEDGER_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
        if (Array.isArray(parsed?.entries)) return parsed.entries;
      }
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    if (externalSeed?.entries) {
      setEntries(externalSeed.entries);
    }
  }, [externalSeed]);

  const didMountLedgerSaveRef = useRef(false);
  useEffect(() => {
    try {
      localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify({ entries }));
    } catch {
      // ignore
    }
    onStateSnapshot?.({ entries });
  }, [entries, onStateSnapshot]);

  const [filterTab, setFilterTab] = useState<'all' | 'receivable' | 'payable' | 'settled' | 'favorites'>('all');
  const [searchText, setSearchText] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [unlockedSettledIds, setUnlockedSettledIds] = useState<Record<string, boolean>>({});
  const [linkingEntryId, setLinkingEntryId] = useState<string | null>(null);
  const [newLinkName, setNewLinkName] = useState('');
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<DebtEntry | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<DebtEntry[] | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const flashMsg = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg((cur) => (cur === msg ? null : cur)), 2400);
  };

  const commitEntries = (updater: (prev: DebtEntry[]) => DebtEntry[]) => {
    setEntries((prev) => {
      setUndoSnapshot(prev.map((x) => ({ ...x, payments: [...x.payments] })));
      return updater(prev);
    });
  };

  const handleUndo = () => {
    if (!undoSnapshot) return;
    setEntries(undoSnapshot);
    setUndoSnapshot(null);
    flashMsg('تم التراجع خطوة واحدة');
  };

  const appendThreeZeros = (
    setter: React.Dispatch<React.SetStateAction<string>>,
    current: string
  ) => {
    const clean = current.replace(/[^\d.]/g, '');
    if (!clean || clean === '0') {
      setter('1000');
      return;
    }
    setter(`${clean}000`);
  };

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [direction, setDirection] = useState<DebtDirection>('receivable');
  const [billingMode, setBillingMode] = useState<DebtBillingMode>('lump_sum');
  const [personName, setPersonName] = useState('');
  const [phone, setPhone] = useState('');
  const [projectOrReason, setProjectOrReason] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [initialPaid, setInitialPaid] = useState('');
  const [date, setDate] = useState(todayIso());

  // Inline payment & partial return boxes
  const [payingEntryId, setPayingEntryId] = useState<string | null>(null);
  const [paymentAmountInput, setPaymentAmountInput] = useState('');
  const [paymentNoteInput, setPaymentNoteInput] = useState('');
  const [returningEntryId, setReturningEntryId] = useState<string | null>(null);
  const [returnAmountInput, setReturnAmountInput] = useState('');
  const [returnNoteInput, setReturnNoteInput] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [clientsVersion, setClientsVersion] = useState(0);

  useEffect(() => {
    const activeId = expandedRowId || payingEntryId || returningEntryId;
    if (!activeId || linkingEntryId || confirmDeleteEntry) return;
    const handleOutside = (ev: PointerEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      if (target.closest(`[data-debt-row-id="${activeId}"]`)) return;
      // Don't collapse when interacting with portal popovers (e.g. InlineCalcInput)
      if (target.closest('.fixed.z-\\[120\\]') || target.closest('.fixed.z-\\[160\\]')) return;
      setExpandedRowId(null);
      setPayingEntryId(null);
      setReturningEntryId(null);
    };
    document.addEventListener('pointerdown', handleOutside, true);
    return () => document.removeEventListener('pointerdown', handleOutside, true);
  }, [expandedRowId, payingEntryId, returningEntryId, linkingEntryId, confirmDeleteEntry]);

  useSubBackHandler(Boolean(confirmDeleteEntry), () => setConfirmDeleteEntry(null));
  useSubBackHandler(Boolean(linkingEntryId), () => {
    setLinkingEntryId(null);
    setNewLinkName('');
  });
  useSubBackHandler(showAddForm, () => resetForm(true));

  const savedCustomerNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const prof of loadClientProfiles()) {
      const k = normalizeCustomerKey(prof.nameAr);
      if (k && !map.has(k)) map.set(k, prof.nameAr.trim());
    }
    for (const proj of loadSavedProjects()) {
      const nm = proj.customerName?.trim();
      const k = normalizeCustomerKey(nm);
      if (k && nm && !map.has(k)) map.set(k, nm);
    }
    for (const e of entries) {
      const k = normalizeCustomerKey(e.personName);
      if (k && !map.has(k)) map.set(k, e.personName.trim());
    }
    return Array.from(map.values());
  }, [entries, clientsVersion]);

  const summary = useMemo(() => {
    let receivableTotal = 0;
    let receivableRemaining = 0;
    let payableTotal = 0;
    let payableRemaining = 0;

    for (const e of entries) {
      const rem = Math.max(0, e.totalAmount - e.paidAmount);
      if (e.direction === 'receivable') {
        receivableTotal += e.totalAmount;
        receivableRemaining += rem;
      } else {
        payableTotal += e.totalAmount;
        payableRemaining += rem;
      }
    }

    return {
      receivableTotal,
      receivableRemaining,
      payableTotal,
      payableRemaining,
      netBalance: receivableRemaining - payableRemaining,
    };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return entries.filter((e) => {
      const rem = Math.max(0, e.totalAmount - e.paidAmount);
      if (filterTab === 'favorites' && !e.isFavorite) return false;
      if (filterTab === 'receivable' && (e.direction !== 'receivable' || (rem === 0 && e.billingMode !== 'points'))) return false;
      if (filterTab === 'payable' && (e.direction !== 'payable' || (rem === 0 && e.billingMode !== 'points'))) return false;
      if (filterTab === 'settled' && (rem > 0 || (e.billingMode === 'points' && e.totalAmount === 0))) return false;

      if (!q) return true;
      return (
        e.personName.toLowerCase().includes(q) ||
        e.projectOrReason.toLowerCase().includes(q) ||
        e.phone.toLowerCase().includes(q)
      );
    });
  }, [entries, filterTab, searchText]);

  const resetForm = (closeForm = false) => {
    setEditingId(null);
    setDirection('receivable');
    setBillingMode('lump_sum');
    setPersonName('');
    setPhone('');
    setProjectOrReason('');
    setTotalAmount('');
    setInitialPaid('');
    setDate(todayIso());
    if (closeForm) setShowAddForm(false);
  };

  const handleSubmitEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Math.max(0, Number(totalAmount) || 0);
    const rawPaid = Math.max(0, Number(initialPaid) || 0);
    const paid = billingMode === 'points' ? rawPaid : Math.min(total, rawPaid);
    if (!personName.trim()) return;
    if (billingMode === 'lump_sum' && total <= 0) return;

    if (editingId) {
      commitEntries((prev) =>
        prev.map((item) =>
          item.id === editingId
            ? {
                ...item,
                direction,
                billingMode,
                personName: personName.trim(),
                phone: phone.trim(),
                projectOrReason: projectOrReason.trim(),
                totalAmount: billingMode === 'points' ? Math.max(total, paid) : total,
                paidAmount: paid,
                date,
              }
            : item
        )
      );
      flashMsg('تم تعديل القيد وحفظه تلقائياً');
      resetForm(true);
      return;
    }

    const newEntry: DebtEntry = {
      id: `debt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      direction,
      billingMode,
      personName: personName.trim(),
      phone: phone.trim(),
      projectOrReason:
        projectOrReason.trim() ||
        (billingMode === 'points' ? 'عمل بالنقاط (الدفعات مرحلية)' : 'حساب عمل كهربائي'),
      totalAmount: billingMode === 'points' ? Math.max(total, paid) : total,
      paidAmount: paid,
      date,
      isFavorite: false,
      payments:
        paid > 0
          ? [{ id: `pay_${Date.now()}`, amount: paid, date, note: 'دفعة أولى' }]
          : [],
    };
    commitEntries((prev) => [newEntry, ...prev]);
    flashMsg('تمت الإضافة والحفظ تلقائياً');
    resetForm(true);
  };

  const handleStartEdit = (entry: DebtEntry) => {
    setEditingId(entry.id);
    setDirection(entry.direction);
    setBillingMode(entry.billingMode ?? 'lump_sum');
    setPersonName(entry.personName);
    setPhone(entry.phone);
    setProjectOrReason(entry.projectOrReason);
    setTotalAmount(entry.totalAmount > 0 ? String(entry.totalAmount) : '');
    setInitialPaid(entry.paidAmount > 0 ? String(entry.paidAmount) : '');
    setDate(entry.date);
    setShowAddForm(true);
  };

  const handleAddPayment = (entryId: string) => {
    const amt = Math.max(0, Number(paymentAmountInput) || 0);
    if (amt <= 0) return;
    commitEntries((prev) =>
      prev.map((item) => {
        if (item.id !== entryId) return item;
        const rem = Math.max(0, item.totalAmount - item.paidAmount);
        const applied =
          item.billingMode === 'points' ? amt : rem > 0 ? Math.min(rem, amt) : amt;
        const nextTotal =
          item.billingMode === 'points'
            ? Math.max(item.totalAmount, item.paidAmount + applied)
            : rem > 0
            ? item.totalAmount
            : item.totalAmount + applied;
        return {
          ...item,
          totalAmount: nextTotal,
          paidAmount: item.paidAmount + applied,
          payments: [
            {
              id: `pay_${Date.now()}`,
              amount: applied,
              date: todayIso(),
              note:
                paymentNoteInput.trim() ||
                (item.billingMode === 'points'
                  ? 'دفعة جزء عمل'
                  : rem > 0
                  ? 'دفعة تسديد'
                  : 'دفعة إضافية'),
            },
            ...item.payments,
          ],
        };
      })
    );
    setPayingEntryId(null);
    setPaymentAmountInput('');
    setPaymentNoteInput('');
    flashMsg('تم تثبيت الدفعة');
  };

  const handleSettleFull = (entryId: string) => {
    commitEntries((prev) =>
      prev.map((item) => {
        if (item.id !== entryId) return item;
        const rem = Math.max(0, item.totalAmount - item.paidAmount);
        if (rem <= 0) return item;
        return {
          ...item,
          paidAmount: item.totalAmount,
          payments: [
            {
              id: `pay_${Date.now()}`,
              amount: rem,
              date: todayIso(),
              note: 'تسديد كامل المبلغ',
            },
            ...item.payments,
          ],
        };
      })
    );
    flashMsg('تم تسديد المبلغ بالكامل');
  };

  const handleReturnPartial = (entryId: string) => {
    const amt = Math.max(0, Number(returnAmountInput) || 0);
    if (amt <= 0) return;
    commitEntries((prev) =>
      prev.map((item) => {
        if (item.id !== entryId) return item;
        const applied = Math.min(item.paidAmount, amt);
        if (applied <= 0) return item;
        return {
          ...item,
          paidAmount: Math.max(0, item.paidAmount - applied),
          payments: [
            {
              id: `ret_${Date.now()}`,
              amount: -applied,
              date: todayIso(),
              note: returnNoteInput.trim() || 'إرجاع جزء من المبلغ',
            },
            ...item.payments,
          ],
        };
      })
    );
    setReturningEntryId(null);
    setReturnAmountInput('');
    setReturnNoteInput('');
    flashMsg('تم تسجيل الإرجاع');
  };

  const handleDeleteEntry = (entryId: string) => {
    commitEntries((prev) => prev.filter((item) => item.id !== entryId));
    if (editingId === entryId) resetForm(true);
    if (expandedRowId === entryId) setExpandedRowId(null);
    setConfirmDeleteEntry(null);
    flashMsg('انحذف القيد — تكدر تتراجع خطوة من الفوك');
  };

  const handleToggleFavoriteEntry = (entryId: string) => {
    setEntries((prev) =>
      prev.map((item) =>
        item.id === entryId ? { ...item, isFavorite: !item.isFavorite } : item
      )
    );
  };

  const handleLinkEntryToCustomer = (entryId: string, targetCustomerName: string) => {
    const clean = targetCustomerName.trim();
    if (!clean) return;
    commitEntries((prev) =>
      prev.map((item) => (item.id === entryId ? { ...item, personName: clean } : item))
    );
    setLinkingEntryId(null);
    setNewLinkName('');
    flashMsg(`تم الربط بالاسم: ${clean}`);
  };

  const handleCreateAndLinkNewName = (entryId: string) => {
    const clean = newLinkName.trim();
    if (!clean) return;
    const profiles = loadClientProfiles();
    const exists = profiles.some(
      (p) => normalizeCustomerKey(p.nameAr) === normalizeCustomerKey(clean)
    );
    if (!exists) {
      saveClientProfiles([
        {
          id: `cli_${Date.now()}`,
          nameAr: clean,
          phone: linkingTargetEntry?.phone ?? '',
          address: '',
          notes: '',
          updatedAt: Date.now(),
        },
        ...profiles,
      ]);
      setClientsVersion((v) => v + 1);
    }
    handleLinkEntryToCustomer(entryId, clean);
  };

  const getCurrentFilterLabel = () =>
    filterTab === 'receivable'
      ? 'لي (متبقي)'
      : filterTab === 'payable'
      ? 'عليّ (متبقي)'
      : filterTab === 'settled'
      ? 'المسددة'
      : filterTab === 'favorites'
      ? 'المفضلة'
      : 'الكل';

  const handleExportPdf = () => {
    try {
      exportDebtLedgerToPdf(filteredEntries, summary, getCurrentFilterLabel());
      flashMsg('تم تنزيل ملف PDF بنجاح');
    } catch {
      flashMsg('تعذر تنزيل PDF حالياً، حاول مرة أخرى');
    }
  };

  const handleSharePdf = async () => {
    try {
      const res = await shareDebtLedgerPdf(filteredEntries, summary, getCurrentFilterLabel());
      flashMsg(res === 'shared' ? 'تم فتح خيارات المشاركة' : 'تم تنزيل ملف PDF للمشاركة');
    } catch {
      flashMsg('تعذر تجهيز الملف للمشاركة');
    }
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const list = Array.isArray(parsed) ? parsed : parsed?.entries;
        if (Array.isArray(list)) {
          setEntries(list);
        }
      } catch {
        // ignore invalid json
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const linkingTargetEntry = useMemo(
    () => entries.find((e) => e.id === linkingEntryId) ?? null,
    [entries, linkingEntryId]
  );

  return (
    <div className="flex-1 overflow-y-auto p-2.5 sm:p-4 space-y-3 bg-[#eef5ff] dark:bg-[#000000] text-slate-900 dark:text-slate-100 print:overflow-visible print:h-auto print:bg-white print:text-slate-900">
      <div className="max-w-5xl mx-auto space-y-3">
        {/* Print-only Header */}
        <div className="hidden print:block border-b-2 border-slate-900 pb-2 mb-3">
          <h1 className="text-lg font-extrabold text-slate-900">
            {APP_NAME} — سجل الديون والحسابات
          </h1>
          <div className="text-xs text-slate-700 mt-1">
            التاريخ: {todayIso()} · عدد القيود: {filteredEntries.length}
          </div>
        </div>
        {/* Compact Top Bar: Mini Summary + Top-Right + (Add) & Search & Backup/Print Icons */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white/95 dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl px-3 py-2 shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-blue-600/15 border border-blue-500/40 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="grid grid-cols-3 gap-2 sm:gap-4 text-right">
              <div>
                <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">لي</div>
                <div className="text-xs sm:text-sm font-extrabold font-mono-tech text-emerald-700 dark:text-emerald-200 leading-tight">
                  {formatMoney(summary.receivableRemaining)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-rose-700 dark:text-rose-300">عليّ</div>
                <div className="text-xs sm:text-sm font-extrabold font-mono-tech text-rose-700 dark:text-rose-200 leading-tight">
                  {formatMoney(summary.payableRemaining)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-blue-700 dark:text-blue-300">المتبقي</div>
                <div
                  className={`text-xs sm:text-sm font-extrabold font-mono-tech leading-tight ${
                    summary.netBalance >= 0
                      ? 'text-blue-700 dark:text-blue-200'
                      : 'text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {summary.netBalance >= 0 ? '+' : ''}
                  {formatMoney(summary.netBalance)}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 print:hidden shrink-0">
            <button
              type="button"
              disabled={!undoSnapshot}
              onClick={handleUndo}
              title="تراجع خطوة"
              aria-label="تراجع خطوة"
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-blue-700 dark:text-blue-300 disabled:opacity-35 hover:border-blue-500 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (showAddForm) {
                  resetForm(true);
                } else {
                  resetForm(false);
                  setShowAddForm(true);
                }
              }}
              title="إضافة دين جديد"
              className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors text-white ${
                showAddForm
                  ? 'bg-blue-500 border-blue-400'
                  : 'bg-blue-600 hover:bg-blue-500 border-blue-500'
              }`}
            >
              {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowSearchBar((s) => !s);
                if (showSearchBar) setSearchText('');
              }}
              title="بحث في الديون"
              className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors ${
                showSearchBar || searchText
                  ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
                  : 'bg-white dark:bg-[#121215] border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="استيراد سجل الديون"
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] cursor-pointer"
            >
              <Upload className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              title="تنزيل القائمة بصيغة PDF"
              aria-label="تنزيل القائمة بصيغة PDF"
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleSharePdf}
              title="إرسال / مشاركة ملف PDF"
              aria-label="إرسال / مشاركة ملف PDF"
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold shadow-xs print:hidden">
            {statusMsg}
          </div>
        )}

        {/* Toggleable Search Bar */}
        {showSearchBar && (
          <div className="flex items-center gap-2 bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-xl px-3 py-2 print:hidden">
            <Search className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="ابحث باسم الزبون أو المشروع أو الهاتف..."
              className="flex-1 bg-transparent text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none"
            />
            {searchText && (
              <button
                type="button"
                onClick={() => setSearchText('')}
                className="text-xs text-slate-500 cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>
        )}

        {/* Toggleable Add / Edit Entry Form (revealed when + icon in top bar is clicked) */}
        {showAddForm && (
          <form
            onSubmit={handleSubmitEntry}
            className="print:hidden bg-white dark:bg-[#121215] border-2 border-blue-400 dark:border-blue-500/70 rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                {editingId ? 'تعديل قيد مالي' : 'إضافة دين جديد'}
              </span>
              <div className="flex items-center gap-1.5 bg-[#f4f8ff] dark:bg-[#0c0c0f] p-1 rounded-xl border border-blue-200/80 dark:border-[#26262b]">
                <button
                  type="button"
                  onClick={() => setDirection('receivable')}
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                    direction === 'receivable'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  لي (أطلب زبون)
                </button>
                <button
                  type="button"
                  onClick={() => setDirection('payable')}
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                    direction === 'payable'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  عليّ (مطلوب لمحل/عامل)
                </button>
              </div>
            </div>

            {/* Billing Mode Choice: Points vs Lump Sum */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5 bg-[#f4f8ff] dark:bg-[#0c0c0f] p-1 rounded-xl border border-blue-200/80 dark:border-[#26262b] w-fit">
                <button
                  type="button"
                  onClick={() => setBillingMode('lump_sum')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                    billingMode === 'lump_sum'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  الحساب بالمجمل
                </button>
                <button
                  type="button"
                  onClick={() => setBillingMode('points')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                    billingMode === 'points'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  الحساب بالنقاط
                </button>
              </div>
              <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                {billingMode === 'points'
                  ? 'الحساب بالنقاط: المبلغ النهائي يُعرف بعد إكمال الشغل، وتُسجّل الدفعات بعد كل جزء عمل.'
                  : 'الحساب بالمجمل: يتم الاتفاق على المبلغ الكلي مسبقاً وتُسجّل الدفعات المتبقية.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="space-y-1.5">
                {savedCustomerNames.length > 0 && (
                  <CustomerPickerDropdown
                    customers={savedCustomerNames}
                    value={savedCustomerNames.includes(personName) ? personName : ''}
                    allowCustomNew={false}
                    emptyLabel="اختار من الأسماء المحفوظة للربط..."
                    accentClass="blue"
                    onChange={(nextVal, mode) => {
                      if (mode === 'existing' && nextVal) setPersonName(nextVal);
                      if (mode === 'none') setPersonName('');
                    }}
                  />
                )}
                <input
                  type="text"
                  required
                  autoFocus
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder={direction === 'receivable' ? 'اسم الزبون...' : 'اسم المحل أو العامل...'}
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-sm font-bold text-slate-900 dark:text-white"
                />
              </div>
              <input
                type="text"
                value={projectOrReason}
                onChange={(e) => setProjectOrReason(e.target.value)}
                placeholder="السبب / المشروع (مثال: تأسيس منزل)"
                className="px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-sm font-bold text-slate-900 dark:text-white"
              />
              <div className="flex items-center gap-1">
                <InlineCalcInput
                  required={billingMode === 'lump_sum'}
                  min={0}
                  value={totalAmount}
                  onChangeValue={setTotalAmount}
                  placeholder={
                    billingMode === 'points'
                      ? 'المبلغ التقديري (اختياري)'
                      : 'المبلغ الكلي (د.ع)'
                  }
                  inputClassName="pr-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-sm font-mono-tech font-bold text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => appendThreeZeros(setTotalAmount, totalAmount)}
                  title="إضافة 3 أصفار"
                  className="shrink-0 px-2 py-2 rounded-xl bg-blue-600/15 hover:bg-blue-600 hover:text-white border border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300 font-mono-tech text-xs font-extrabold cursor-pointer"
                >
                  000
                </button>
              </div>
              <div className="flex items-center gap-1">
                <InlineCalcInput
                  min={0}
                  value={initialPaid}
                  onChangeValue={setInitialPaid}
                  placeholder="المدفوع (اختياري)"
                  inputClassName="pr-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-sm font-mono-tech font-bold text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => appendThreeZeros(setInitialPaid, initialPaid)}
                  title="إضافة 3 أصفار"
                  className="shrink-0 px-2 py-2 rounded-xl bg-blue-600/15 hover:bg-blue-600 hover:text-white border border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300 font-mono-tech text-xs font-extrabold cursor-pointer"
                >
                  000
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="الهاتف"
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-sm font-mono-tech font-bold text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-extrabold cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>{editingId ? 'حفظ' : 'إضافة'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => resetForm(true)}
                  className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap items-center gap-1 bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] p-1 rounded-xl">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'receivable', label: 'لي (متبقي)' },
                { id: 'payable', label: 'عليّ (متبقي)' },
                { id: 'settled', label: 'المسددة' },
                { id: 'favorites', label: 'المفضلة' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  filterTab === t.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Clean Customer Rows: Name + Amounts + Link Icon + Expand Arrow */}
        {filteredEntries.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] text-center text-sm text-slate-600 dark:text-slate-400">
            ماكو قيود مطابقة هسه. اضغط على علامة (+) فوك حتى تضيف دين جديد.
          </div>
        ) : (
          <div className="space-y-2">
            {filteredEntries.map((item) => {
              const remaining = Math.max(0, item.totalAmount - item.paidAmount);
              const isSettled = remaining === 0;
              const isReceivable = item.direction === 'receivable';
              const isUnlocked = Boolean(unlockedSettledIds[item.id]);
              const isExpanded =
                expandedRowId === item.id ||
                payingEntryId === item.id ||
                returningEntryId === item.id;

              return (
                <div
                  key={item.id}
                  data-debt-row-id={item.id}
                  className="bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl p-3 shadow-xs space-y-2.5"
                >
                  {/* Collapsed Row Header: ONLY Name + Amounts + Link2 Icon + Expand Arrow */}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedRowId(isExpanded ? null : item.id)}
                      className="flex-1 flex flex-wrap items-center justify-between gap-2 text-right min-w-0 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-xs font-extrabold shrink-0 ${
                            isReceivable
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {isReceivable ? 'لي' : 'عليّ'}
                        </span>
                        <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                          {item.personName}
                        </span>
                        <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                          {item.billingMode === 'points' ? 'بالنقاط' : 'بالمجمل'}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-right font-mono-tech shrink-0">
                        <div className="hidden sm:block">
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">الكلي</div>
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            {formatMoney(item.totalAmount)}
                          </div>
                        </div>
                        <div className="hidden sm:block">
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">الواصل</div>
                          <div className="text-xs font-bold text-blue-600 dark:text-blue-400">
                            {formatMoney(item.paidAmount)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {item.billingMode === 'points' ? 'الواصل / المتبقي' : 'المتبقي'}
                          </div>
                          <div
                            className={`text-xs sm:text-sm font-extrabold ${
                              isSettled && item.billingMode !== 'points'
                                ? 'text-slate-400 line-through'
                                : isReceivable
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {item.billingMode === 'points' && remaining === 0
                              ? formatMoney(item.paidAmount)
                              : formatMoney(remaining)}
                          </div>
                        </div>
                      </div>
                    </button>

                    {/* Favorite + Link Icon beside Expand Arrow */}
                    <div className="flex items-center gap-1 shrink-0 print:hidden">
                      <button
                        type="button"
                        onClick={() => handleToggleFavoriteEntry(item.id)}
                        title={item.isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                        className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
                          item.isFavorite
                            ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-400 text-amber-500'
                            : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-400 hover:text-amber-500'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${item.isFavorite ? 'fill-amber-400' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLinkingEntryId(item.id);
                          setNewLinkName('');
                        }}
                        title="ربط الاسم باسم زبون محفوظ سابقاً"
                        className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-blue-600 dark:text-blue-400 hover:border-blue-500 cursor-pointer"
                      >
                        <Link2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedRowId(isExpanded ? null : item.id)}
                        title={isExpanded ? 'طي حساب الزبون' : 'فتح حساب الزبون'}
                        className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-blue-600 dark:text-blue-400 cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Customer Debt Details & Action Options */}
                  {isExpanded && (
                    <div className="pt-2.5 border-t border-blue-100 dark:border-[#26262b] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                        <div>
                          {item.projectOrReason} · <span className="font-mono-tech">{item.date}</span>
                          {item.phone ? ` · ${item.phone}` : ''}
                        </div>
                        <div className="flex sm:hidden items-center gap-3 font-mono-tech font-bold">
                          <span>الكلي: {formatMoney(item.totalAmount)}</span>
                          <span className="text-blue-600 dark:text-blue-400">
                            الواصل: {formatMoney(item.paidAmount)}
                          </span>
                        </div>
                      </div>

                      {/* Quick Actions Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(!isSettled || isUnlocked) && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayingEntryId(payingEntryId === item.id ? null : item.id);
                                setReturningEntryId(null);
                                setPaymentAmountInput('');
                                setPaymentNoteInput('');
                              }}
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>إضافة دفعة</span>
                            </button>
                          )}

                          {!isSettled && (
                            <button
                              type="button"
                              onClick={() => handleSettleFull(item.id)}
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>تسديد كامل</span>
                            </button>
                          )}

                          {item.paidAmount > 0 && (!isSettled || isUnlocked) && (
                            <button
                              type="button"
                              onClick={() => {
                                setReturningEntryId(returningEntryId === item.id ? null : item.id);
                                setPayingEntryId(null);
                                setReturnAmountInput('');
                                setReturnNoteInput('');
                              }}
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>إرجاع جزء</span>
                            </button>
                          )}

                          {isSettled && !isUnlocked && (
                            <button
                              type="button"
                              onClick={() =>
                                setUnlockedSettledIds((prev) => ({ ...prev, [item.id]: true }))
                              }
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>تعديل بعد التسديد</span>
                            </button>
                          )}

                          {item.payments.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedHistoryId(expandedHistoryId === item.id ? null : item.id)
                              }
                              className="px-2.5 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              السجل ({item.payments.length})
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(item)}
                            title="تعديل بيانات القيد"
                            className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-300 hover:text-blue-600 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEntry(item)}
                            title="حذف"
                            className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-500 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Inline Partial Payment Form */}
                      {payingEntryId === item.id && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={1}
                              max={
                                item.billingMode !== 'points' && remaining > 0
                                  ? remaining
                                  : undefined
                              }
                              value={paymentAmountInput}
                              onChange={(e) => setPaymentAmountInput(e.target.value)}
                              placeholder={
                                item.billingMode === 'points'
                                  ? 'مبلغ دفعة جزء العمل'
                                  : remaining > 0
                                  ? `المبلغ (الحد ${remaining})`
                                  : 'مبلغ الدفعة الجديدة'
                              }
                              className="w-36 px-2.5 py-1.5 rounded-lg border border-blue-400 bg-[#f4f8ff] dark:bg-[#0c0c0f] text-xs font-mono-tech font-bold"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                appendThreeZeros(setPaymentAmountInput, paymentAmountInput)
                              }
                              className="px-2 py-1.5 rounded-lg bg-blue-600/15 border border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300 font-mono-tech text-[11px] font-extrabold cursor-pointer"
                            >
                              000
                            </button>
                          </div>
                          <input
                            type="text"
                            value={paymentNoteInput}
                            onChange={(e) => setPaymentNoteInput(e.target.value)}
                            placeholder="ملاحظة الدفعة..."
                            className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-xs font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddPayment(item.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                          >
                            تثبيت الدفعة
                          </button>
                        </div>
                      )}

                      {/* Inline Partial Return / Refund Form */}
                      {returningEntryId === item.id && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={1}
                              max={item.paidAmount}
                              value={returnAmountInput}
                              onChange={(e) => setReturnAmountInput(e.target.value)}
                              placeholder={`المرجع (الحد ${item.paidAmount})`}
                              className="w-36 px-2.5 py-1.5 rounded-lg border border-amber-500 bg-amber-50/50 dark:bg-[#0c0c0f] text-xs font-mono-tech font-bold"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                appendThreeZeros(setReturnAmountInput, returnAmountInput)
                              }
                              className="px-2 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400 text-amber-800 dark:text-amber-300 font-mono-tech text-[11px] font-extrabold cursor-pointer"
                            >
                              000
                            </button>
                          </div>
                          <input
                            type="text"
                            value={returnNoteInput}
                            onChange={(e) => setReturnNoteInput(e.target.value)}
                            placeholder="سبب الإرجاع (اختياري)..."
                            className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-xs font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => handleReturnPartial(item.id)}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer"
                          >
                            تثبيت الإرجاع
                          </button>
                        </div>
                      )}

                      {/* Payment & Return History */}
                      {expandedHistoryId === item.id && item.payments.length > 0 && (
                        <div className="bg-[#f4f8ff] dark:bg-[#0c0c0f] rounded-xl p-2.5 space-y-1 text-xs">
                          {item.payments.map((p) => (
                            <div key={p.id} className="flex items-center justify-between">
                              <span className="text-slate-700 dark:text-slate-300">
                                {p.note || 'دفعة'} · <span className="font-mono-tech">{p.date}</span>
                              </span>
                              <span
                                className={`font-mono-tech font-extrabold ${
                                  p.amount < 0
                                    ? 'text-amber-700 dark:text-amber-300'
                                    : 'text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {p.amount < 0
                                  ? `إرجاع ${formatMoney(Math.abs(p.amount))}`
                                  : formatMoney(p.amount)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Link Customer Name to Previously Saved Customer Modal */}
      {linkingTargetEntry && (
        <div
          onClick={() => setLinkingEntryId(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>ربط «{linkingTargetEntry.personName}» باسم محفوظ</span>
              </h3>
              <button
                type="button"
                onClick={() => setLinkingEntryId(null)}
                className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {savedCustomerNames.filter(
              (nm) =>
                normalizeCustomerKey(nm) !== normalizeCustomerKey(linkingTargetEntry.personName)
            ).length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-2">
                ماكو أسماء ثانية محفوظة — تكدر تضيف اسم جديد جوه مباشرة.
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto space-y-1.5">
                {savedCustomerNames
                  .filter(
                    (nm) =>
                      normalizeCustomerKey(nm) !==
                      normalizeCustomerKey(linkingTargetEntry.personName)
                  )
                  .map((nm) => (
                    <button
                      key={nm}
                      type="button"
                      onClick={() => handleLinkEntryToCustomer(linkingTargetEntry.id, nm)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-600 hover:text-white border border-blue-200 dark:border-[#26262b] text-xs font-extrabold text-slate-900 dark:text-white cursor-pointer transition-colors"
                    >
                      <span>{nm}</span>
                      <Link2 className="w-3.5 h-3.5 opacity-75" />
                    </button>
                  ))}
              </div>
            )}

            <div className="pt-2 border-t border-blue-100 dark:border-[#26262b] space-y-2">
              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                أو إضافة اسم جديد والربط به مباشرة:
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newLinkName}
                  onChange={(e) => setNewLinkName(e.target.value)}
                  placeholder="اكتب الاسم الجديد..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-xs font-bold text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={!newLinkName.trim()}
                  onClick={() => handleCreateAndLinkNewName(linkingTargetEntry.id)}
                  className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-45 text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  إضافة وربط
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Debt Confirmation Modal */}
      {confirmDeleteEntry && (
        <div
          onClick={() => setConfirmDeleteEntry(null)}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 shadow-2xl space-y-3"
          >
            <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              تأكيد حذف القيد المالي
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              متأكد تريد تحذف دين «{confirmDeleteEntry.personName}» بقيمة{' '}
              <span className="font-mono-tech font-bold">
                {formatMoney(confirmDeleteEntry.totalAmount)}
              </span>
              ؟ تكدر تتراجع خطوة بعد الحذف مباشرة.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleDeleteEntry(confirmDeleteEntry.id)}
                className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
              >
                نعم، احذف
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteEntry(null)}
                className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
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
