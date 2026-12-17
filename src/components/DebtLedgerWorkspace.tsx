import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  FilePlus2,
  FolderOpen,
  Link2,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  loadClientProfiles,
  loadSavedProjects,
  normalizeCustomerKey,
  SavedProjectMeta,
} from '../utils/projectStore';
import { exportDebtLedgerToPdf } from '../utils/exportHelpers';
import { CustomerPickerDropdown } from './CustomerPickerDropdown';
import { SwipeableSavedProjectCard } from './SwipeableSavedProjectCard';

export type DebtDirection = 'receivable' | 'payable'; // receivable = لي, payable = عليّ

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
  savedProjects,
  favoriteProjectIds = [],
  onToggleFavoriteProject,
  onSelectSavedProject,
  onDeleteSavedProject,
  onStartNewProject,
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

  useEffect(() => {
    try {
      localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify({ entries }));
    } catch {
      // ignore
    }
    onStateSnapshot?.({ entries });
  }, [entries, onStateSnapshot]);

  const [filterTab, setFilterTab] = useState<'all' | 'receivable' | 'payable' | 'settled'>('all');
  const [searchText, setSearchText] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [showOpenPicker, setShowOpenPicker] = useState(false);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [unlockedSettledIds, setUnlockedSettledIds] = useState<Record<string, boolean>>({});
  const [linkingEntryId, setLinkingEntryId] = useState<string | null>(null);

  const ledgerSavedList = useMemo(() => {
    const src = savedProjects ?? loadSavedProjects();
    return src.filter((p) => p.section === 'ledger');
  }, [savedProjects, showOpenPicker]);

  const handleNewLedgerFile = () => {
    setEntries([]);
    resetForm(true);
    setShowOpenPicker(false);
    onStartNewProject?.();
  };

  const handleOpenSavedLedger = (proj: SavedProjectMeta) => {
    setShowOpenPicker(false);
    if (onSelectSavedProject) {
      onSelectSavedProject(proj);
      return;
    }
    const p = proj.payload as DebtLedgerSavedPayload | undefined;
    if (p?.entries) setEntries(p.entries);
  };

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [direction, setDirection] = useState<DebtDirection>('receivable');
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
  }, [entries]);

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
      if (filterTab === 'receivable' && (e.direction !== 'receivable' || rem === 0)) return false;
      if (filterTab === 'payable' && (e.direction !== 'payable' || rem === 0)) return false;
      if (filterTab === 'settled' && rem > 0) return false;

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
    const paid = Math.min(total, Math.max(0, Number(initialPaid) || 0));
    if (!personName.trim() || total <= 0) return;

    if (editingId) {
      setEntries((prev) =>
        prev.map((item) =>
          item.id === editingId
            ? {
                ...item,
                direction,
                personName: personName.trim(),
                phone: phone.trim(),
                projectOrReason: projectOrReason.trim(),
                totalAmount: total,
                paidAmount: paid,
                date,
              }
            : item
        )
      );
      resetForm(true);
      return;
    }

    const newEntry: DebtEntry = {
      id: `debt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      direction,
      personName: personName.trim(),
      phone: phone.trim(),
      projectOrReason: projectOrReason.trim() || 'حساب عمل كهربائي',
      totalAmount: total,
      paidAmount: paid,
      date,
      payments:
        paid > 0
          ? [{ id: `pay_${Date.now()}`, amount: paid, date, note: 'دفعة أولى' }]
          : [],
    };
    setEntries((prev) => [newEntry, ...prev]);
    resetForm(true);
  };

  const handleStartEdit = (entry: DebtEntry) => {
    setEditingId(entry.id);
    setDirection(entry.direction);
    setPersonName(entry.personName);
    setPhone(entry.phone);
    setProjectOrReason(entry.projectOrReason);
    setTotalAmount(String(entry.totalAmount));
    setInitialPaid(String(entry.paidAmount));
    setDate(entry.date);
    setShowAddForm(true);
  };

  const handleAddPayment = (entryId: string) => {
    const amt = Math.max(0, Number(paymentAmountInput) || 0);
    if (amt <= 0) return;
    setEntries((prev) =>
      prev.map((item) => {
        if (item.id !== entryId) return item;
        const rem = Math.max(0, item.totalAmount - item.paidAmount);
        // If already settled (rem === 0), adding a payment increases both total & paid cleanly as a new recorded payment
        const applied = rem > 0 ? Math.min(rem, amt) : amt;
        const nextTotal = rem > 0 ? item.totalAmount : item.totalAmount + applied;
        return {
          ...item,
          totalAmount: nextTotal,
          paidAmount: item.paidAmount + applied,
          payments: [
            {
              id: `pay_${Date.now()}`,
              amount: applied,
              date: todayIso(),
              note: paymentNoteInput.trim() || (rem > 0 ? 'دفعة تسديد' : 'دفعة إضافية'),
            },
            ...item.payments,
          ],
        };
      })
    );
    setPayingEntryId(null);
    setPaymentAmountInput('');
    setPaymentNoteInput('');
  };

  const handleSettleFull = (entryId: string) => {
    setEntries((prev) =>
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
  };

  const handleReturnPartial = (entryId: string) => {
    const amt = Math.max(0, Number(returnAmountInput) || 0);
    if (amt <= 0) return;
    setEntries((prev) =>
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
  };

  const handleDeleteEntry = (entryId: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== entryId));
    if (editingId === entryId) resetForm(true);
    if (expandedRowId === entryId) setExpandedRowId(null);
  };

  const handleLinkEntryToCustomer = (entryId: string, targetCustomerName: string) => {
    setEntries((prev) =>
      prev.map((item) =>
        item.id === entryId ? { ...item, personName: targetCustomerName.trim() } : item
      )
    );
    setLinkingEntryId(null);
  };

  const handleExportPdf = () => {
    const filterLabel =
      filterTab === 'receivable'
        ? 'لي (متبقي)'
        : filterTab === 'payable'
        ? 'عليّ (متبقي)'
        : filterTab === 'settled'
        ? 'المسددة'
        : 'الكل';
    exportDebtLedgerToPdf(filteredEntries, summary, filterLabel);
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
    <div className="flex-1 overflow-y-auto p-2.5 sm:p-4 space-y-3 bg-[#eef5ff] dark:bg-[#181c22] text-slate-900 dark:text-slate-100 print:overflow-visible print:h-auto print:bg-white print:text-slate-900">
      <div className="max-w-5xl mx-auto space-y-3">
        {/* Print-only Header */}
        <div className="hidden print:block border-b-2 border-slate-900 pb-2 mb-3">
          <h1 className="text-lg font-extrabold text-slate-900">
            ورشة الكهربائي — سجل الديون والحسابات
          </h1>
          <div className="text-xs text-slate-700 mt-1">
            التاريخ: {todayIso()} · عدد القيود: {filteredEntries.length}
          </div>
        </div>
        {/* Compact Top Bar: Mini Summary + Top-Right + (Add) & Search & Backup/Print Icons */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white/95 dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] rounded-2xl px-3 py-2 shadow-xs">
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
              onClick={handleNewLedgerFile}
              title="فتح ملف جديد"
              aria-label="فتح ملف جديد"
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300 hover:border-blue-500 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowOpenPicker((s) => !s)}
                title="فتح ملف سابق"
                aria-label="فتح ملف سابق"
                className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors ${
                  showOpenPicker
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300 hover:border-blue-500'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
              </button>

              {showOpenPicker && (
                <div className="absolute left-0 top-10 z-50 w-64 bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-2.5 shadow-2xl space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-extrabold text-slate-900 dark:text-blue-200 pb-1 border-b border-blue-200/80 dark:border-[#303947]">
                    <span>ملفات الديون المحفوظة</span>
                    <button
                      type="button"
                      onClick={() => setShowOpenPicker(false)}
                      className="p-0.5 text-slate-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {ledgerSavedList.length === 0 ? (
                    <div className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                      لا توجد ملفات محفوظة بعد
                    </div>
                  ) : (
                    <div className="max-h-56 overflow-y-auto space-y-1.5">
                      {ledgerSavedList.map((proj) => (
                        <SwipeableSavedProjectCard
                          key={proj.id}
                          project={proj}
                          compact
                          isFavorite={favoriteProjectIds.includes(proj.id)}
                          onOpen={handleOpenSavedLedger}
                          onToggleFavorite={(id) => onToggleFavoriteProject?.(id)}
                          onDelete={(p) => onDeleteSavedProject?.(p)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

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
              className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors ${
                showAddForm
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white'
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
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-800 dark:text-slate-100 hover:border-blue-500'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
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
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-800 dark:text-slate-100 hover:border-blue-500 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              title="تنزيل القائمة بصيغة PDF"
              aria-label="تنزيل القائمة بصيغة PDF"
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              title="طباعة قائمة الديون"
              aria-label="طباعة قائمة الديون"
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-800 dark:text-slate-100 hover:border-blue-500 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Toggleable Search Bar */}
        {showSearchBar && (
          <div className="flex items-center gap-2 bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-xl px-3 py-2 print:hidden">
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
            className="print:hidden bg-white dark:bg-[#222831] border-2 border-blue-400 dark:border-blue-500/70 rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                {editingId ? 'تعديل قيد مالي' : 'إضافة دين جديد'}
              </span>
              <div className="flex items-center gap-1.5 bg-[#f4f8ff] dark:bg-[#191f28] p-1 rounded-xl border border-blue-200/80 dark:border-[#303947]">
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="space-y-1.5">
                {savedCustomerNames.length > 0 && (
                  <CustomerPickerDropdown
                    customers={savedCustomerNames}
                    value={savedCustomerNames.includes(personName) ? personName : ''}
                    allowCustomNew={false}
                    emptyLabel="اختر من الأسماء المحفوظة للربط..."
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
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-sm font-bold text-slate-900 dark:text-white"
                />
              </div>
              <input
                type="text"
                value={projectOrReason}
                onChange={(e) => setProjectOrReason(e.target.value)}
                placeholder="السبب / المشروع (مثال: تأسيس منزل)"
                className="px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-sm font-bold text-slate-900 dark:text-white"
              />
              <input
                type="number"
                required
                min={1}
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="المبلغ الكلي (د.ع)"
                className="px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-sm font-mono-tech font-bold text-slate-900 dark:text-white"
              />
              <input
                type="number"
                min={0}
                value={initialPaid}
                onChange={(e) => setInitialPaid(e.target.value)}
                placeholder="المدفوع (اختياري)"
                className="px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-sm font-mono-tech font-bold text-slate-900 dark:text-white"
              />
              <div className="flex items-center gap-2">
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="الهاتف"
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-sm font-mono-tech font-bold text-slate-900 dark:text-white"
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
                  className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-[#191f28] text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap items-center gap-1 bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] p-1 rounded-xl">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'receivable', label: 'لي (متبقي)' },
                { id: 'payable', label: 'عليّ (متبقي)' },
                { id: 'settled', label: 'المسددة' },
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
          <div className="p-8 rounded-2xl bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] text-center text-sm text-slate-600 dark:text-slate-400">
            لا توجد قيود مطابقة حالياً. اضغط على أيقونة (+) في الأعلى لإضافة دين جديد.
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
                  className="bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] rounded-2xl p-3 shadow-xs space-y-2.5"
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
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">المتبقي</div>
                          <div
                            className={`text-xs sm:text-sm font-extrabold ${
                              isSettled
                                ? 'text-slate-400 line-through'
                                : isReceivable
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {formatMoney(remaining)}
                          </div>
                        </div>
                      </div>
                    </button>

                    {/* Link Icon beside the Expand Arrow */}
                    <div className="flex items-center gap-1 shrink-0 print:hidden">
                      <button
                        type="button"
                        onClick={() => setLinkingEntryId(item.id)}
                        title="ربط الاسم باسم زبون محفوظ سابقاً"
                        className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 hover:border-blue-500 cursor-pointer"
                      >
                        <Link2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedRowId(isExpanded ? null : item.id)}
                        title={isExpanded ? 'طي حساب الزبون' : 'فتح حساب الزبون'}
                        className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 cursor-pointer"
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
                    <div className="pt-2.5 border-t border-blue-100 dark:border-[#303947] space-y-2.5">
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
                              className="px-2.5 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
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
                            className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-700 dark:text-slate-300 hover:text-blue-600 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEntry(item.id)}
                            title="حذف"
                            className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-500 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Inline Partial Payment Form */}
                      {payingEntryId === item.id && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="number"
                            min={1}
                            max={remaining > 0 ? remaining : undefined}
                            value={paymentAmountInput}
                            onChange={(e) => setPaymentAmountInput(e.target.value)}
                            placeholder={
                              remaining > 0 ? `المبلغ (الحد ${remaining})` : 'مبلغ الدفعة الجديدة'
                            }
                            className="w-44 px-2.5 py-1.5 rounded-lg border border-blue-400 bg-[#f4f8ff] dark:bg-[#191f28] text-xs font-mono-tech font-bold"
                          />
                          <input
                            type="text"
                            value={paymentNoteInput}
                            onChange={(e) => setPaymentNoteInput(e.target.value)}
                            placeholder="ملاحظة الدفعة..."
                            className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-xs font-bold"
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
                          <input
                            type="number"
                            min={1}
                            max={item.paidAmount}
                            value={returnAmountInput}
                            onChange={(e) => setReturnAmountInput(e.target.value)}
                            placeholder={`المبلغ المرجع (الحد ${item.paidAmount})`}
                            className="w-44 px-2.5 py-1.5 rounded-lg border border-amber-500 bg-amber-50/50 dark:bg-[#191f28] text-xs font-mono-tech font-bold"
                          />
                          <input
                            type="text"
                            value={returnNoteInput}
                            onChange={(e) => setReturnNoteInput(e.target.value)}
                            placeholder="سبب الإرجاع (اختياري)..."
                            className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-xs font-bold"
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
                        <div className="bg-[#f4f8ff] dark:bg-[#191f28] rounded-xl p-2.5 space-y-1 text-xs">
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
            className="w-full max-w-sm bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>ربط «{linkingTargetEntry.personName}» باسم محفوظ</span>
              </h3>
              <button
                type="button"
                onClick={() => setLinkingEntryId(null)}
                className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {savedCustomerNames.filter(
              (nm) =>
                normalizeCustomerKey(nm) !== normalizeCustomerKey(linkingTargetEntry.personName)
            ).length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
                لا توجد أسماء زبائن محفوظة أخرى للربط بها حالياً.
              </div>
            ) : (
              <div className="max-h-60 overflow-y-auto space-y-1.5">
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
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white border border-blue-200 dark:border-[#303947] text-xs font-extrabold text-slate-900 dark:text-white cursor-pointer transition-colors"
                    >
                      <span>{nm}</span>
                      <Link2 className="w-3.5 h-3.5 opacity-75" />
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
