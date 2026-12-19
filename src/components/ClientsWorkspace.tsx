import React, { useEffect, useMemo, useState } from 'react';
import {
  Cable,
  Calculator,
  ChevronDown,
  ChevronUp,
  Edit3,
  FolderOpen,
  LayoutGrid,
  Link2,
  MapPin,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { computeEntryPoints } from '../data/pointsCatalog';
import { ProjectPointEntry } from '../types/points';
import {
  AppSectionId,
  ClientProfileMeta,
  loadClientProfiles,
  normalizeCustomerKey,
  renameCustomerInProjects,
  saveClientProfiles,
  SavedProjectMeta,
  SECTION_NAMES_AR,
} from '../utils/projectStore';
import { useSubBackHandler } from '../utils/subBackRegistry';
import { CeilingSavedPayload } from './CeilingPlanWorkspace';
import { DebtBillingMode, DebtDirection, DebtEntry } from './DebtLedgerWorkspace';
import { EngineeringCalcSavedPayload } from './EngineeringCalcWorkspace';
import { SwipeableSavedProjectCard } from './SwipeableSavedProjectCard';

interface ClientsWorkspaceProps {
  recentProjects: SavedProjectMeta[];
  favoriteProjectIds?: string[];
  onToggleFavoriteProject?: (projectId: string) => void;
  onOpenProject: (proj: SavedProjectMeta) => void;
  onLaunchNewForCustomer: (section: AppSectionId, customerName: string) => void;
  onDeleteProject: (projectId: string) => void;
  onProjectsUpdated?: () => void;
}

const LEDGER_STORAGE_KEY = 'electrician_debt_ledger_v1';

const SECTION_BADGE_MAP: Partial<
  Record<AppSectionId, { label: string; color: string; icon: React.ReactNode }>
> = {
  points: {
    label: 'حاسبة النقاط',
    color:
      'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800',
    icon: <Calculator className="w-3.5 h-3.5" />,
  },
  ceiling: {
    label: 'مخطط السقف',
    color:
      'text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 border-purple-300 dark:border-purple-800',
    icon: <LayoutGrid className="w-3.5 h-3.5" />,
  },
  calculator: {
    label: 'الأسلاك والأحمال',
    color:
      'text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 border-teal-300 dark:border-teal-800',
    icon: <Cable className="w-3.5 h-3.5" />,
  },
};

const readDebtEntriesFromStorage = (): DebtEntry[] => {
  try {
    const raw = localStorage.getItem(LEDGER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    if (Array.isArray(parsed?.entries)) return parsed.entries;
  } catch {
    // ignore
  }
  return [];
};

export const ClientsWorkspace: React.FC<ClientsWorkspaceProps> = ({
  recentProjects,
  favoriteProjectIds = [],
  onToggleFavoriteProject,
  onOpenProject,
  onLaunchNewForCustomer,
  onDeleteProject,
  onProjectsUpdated,
}) => {
  const [profiles, setProfiles] = useState<ClientProfileMeta[]>(() => loadClientProfiles());
  const [debtEntries, setDebtEntries] = useState<DebtEntry[]>(() => readDebtEntriesFromStorage());
  const [searchText, setSearchText] = useState('');
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [linkingSource, setLinkingSource] = useState<{ key: string; displayName: string } | null>(
    null
  );

  // Add / Edit Client Modal
  const [showClientForm, setShowClientForm] = useState(false);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formNotes, setFormNotes] = useState('');

  // Inline Edit Debt Modal from Customer Profile
  const [editingDebt, setEditingDebt] = useState<DebtEntry | null>(null);
  const [editDebtDirection, setEditDebtDirection] = useState<DebtDirection>('receivable');
  const [editDebtBilling, setEditDebtBilling] = useState<DebtBillingMode>('lump_sum');
  const [editDebtReason, setEditDebtReason] = useState('');
  const [editDebtTotal, setEditDebtTotal] = useState('');
  const [editDebtPaid, setEditDebtPaid] = useState('');
  const [newLinkName, setNewLinkName] = useState('');

  useSubBackHandler(Boolean(editingDebt), () => setEditingDebt(null));
  useSubBackHandler(Boolean(linkingSource), () => setLinkingSource(null));
  useSubBackHandler(showClientForm, () => setShowClientForm(false));

  const openEditDebtModal = (debt: DebtEntry) => {
    setEditingDebt(debt);
    setEditDebtDirection(debt.direction);
    setEditDebtBilling(debt.billingMode ?? 'lump_sum');
    setEditDebtReason(debt.projectOrReason);
    setEditDebtTotal(debt.totalAmount > 0 ? String(debt.totalAmount) : '');
    setEditDebtPaid(debt.paidAmount > 0 ? String(debt.paidAmount) : '');
  };

  const handleSaveEditedDebt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDebt) return;
    const total = Math.max(0, Number(editDebtTotal) || 0);
    const paid =
      editDebtBilling === 'points'
        ? Math.max(0, Number(editDebtPaid) || 0)
        : Math.min(total, Math.max(0, Number(editDebtPaid) || 0));
    const finalTotal = editDebtBilling === 'points' ? Math.max(total, paid) : total;

    const current = readDebtEntriesFromStorage();
    const updated = current.map((d) =>
      d.id === editingDebt.id
        ? {
            ...d,
            direction: editDebtDirection,
            billingMode: editDebtBilling,
            projectOrReason: editDebtReason.trim() || d.projectOrReason,
            totalAmount: finalTotal,
            paidAmount: paid,
          }
        : d
    );
    try {
      localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify({ entries: updated }));
    } catch {
      // ignore
    }
    setDebtEntries(updated);
    setEditingDebt(null);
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

  useEffect(() => {
    saveClientProfiles(profiles);
  }, [profiles]);

  useEffect(() => {
    const onFocus = () => setDebtEntries(readDebtEntriesFromStorage());
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  // Automatically group saved projects + manual profiles + matching debts
  const customerFolders = useMemo(() => {
    interface FolderAccumulator {
      key: string;
      displayName: string;
      profile?: ClientProfileMeta;
      projects: SavedProjectMeta[];
      debts: DebtEntry[];
      lastUpdated: number;
    }

    const map = new Map<string, FolderAccumulator>();

    for (const prof of profiles) {
      const key = normalizeCustomerKey(prof.nameAr);
      if (!key) continue;
      map.set(key, {
        key,
        displayName: prof.nameAr.trim(),
        profile: prof,
        projects: [],
        debts: [],
        lastUpdated: prof.updatedAt || 0,
      });
    }

    for (const proj of recentProjects) {
      const rawCustomerName = proj.customerName?.trim() || proj.nameAr?.trim();
      const shouldInclude =
        Boolean(proj.customerName?.trim()) ||
        proj.section === 'points' ||
        proj.section === 'ceiling' ||
        proj.section === 'calculator';

      if (!shouldInclude || !rawCustomerName) continue;
      const key = normalizeCustomerKey(rawCustomerName);
      if (!key) continue;

      const existing = map.get(key);
      if (existing) {
        existing.projects.push(proj);
        existing.lastUpdated = Math.max(existing.lastUpdated, proj.updatedAt || 0);
      } else {
        map.set(key, {
          key,
          displayName: rawCustomerName,
          projects: [proj],
          debts: [],
          lastUpdated: proj.updatedAt || 0,
        });
      }
    }

    for (const d of debtEntries) {
      const key = normalizeCustomerKey(d.personName);
      if (!key) continue;
      const existing = map.get(key);
      if (existing) {
        existing.debts.push(d);
      }
    }

    const list = Array.from(map.values()).map((folder) => {
      let totalPoints = 0;
      let totalPointsAmount = 0;
      let totalRooms = 0;
      let totalCeilingElements = 0;
      let totalCalcLoads = 0;

      for (const proj of folder.projects) {
        if (proj.section === 'points' && proj.payload) {
          const p = proj.payload as {
            entries?: ProjectPointEntry[];
            pointPrice?: number;
          };
          const price = Number(p.pointPrice ?? 5000);
          for (const e of p.entries ?? []) {
            const pts = computeEntryPoints(
              e.quantity,
              e.unitStep,
              e.selectedPointsPerUnit,
              e.heightMeters
            );
            totalPoints += pts;
            totalPointsAmount += pts * price + (e.agreedFixedAmount ?? 0);
          }
        } else if (proj.section === 'ceiling' && proj.payload) {
          const c = proj.payload as CeilingSavedPayload;
          totalRooms += c.rooms?.length ?? 0;
          totalCeilingElements += c.elements?.length ?? 0;
        } else if (proj.section === 'calculator' && proj.payload) {
          const cal = proj.payload as EngineeringCalcSavedPayload;
          totalCalcLoads += cal.loads?.length ?? 0;
        }
      }

      const debtRemaining = folder.debts.reduce((sum, d) => {
        const rem = Math.max(0, d.totalAmount - d.paidAmount);
        return sum + (d.direction === 'receivable' ? rem : -rem);
      }, 0);

      const combinedAmount = Math.round(totalPointsAmount) + Math.round(debtRemaining);

      return {
        ...folder,
        totalPoints: Number(totalPoints.toFixed(1)),
        totalPointsAmount: Math.round(totalPointsAmount),
        totalRooms,
        totalCeilingElements,
        totalCalcLoads,
        debtRemaining: Math.round(debtRemaining),
        combinedAmount,
      };
    });

    const q = searchText.trim().toLowerCase();
    const filtered = q
      ? list.filter(
          (f) =>
            f.displayName.toLowerCase().includes(q) ||
            (f.profile?.phone ?? '').toLowerCase().includes(q) ||
            (f.profile?.address ?? '').toLowerCase().includes(q) ||
            f.projects.some((p) => p.nameAr.toLowerCase().includes(q))
        )
      : list;

    return filtered.sort((a, b) => b.lastUpdated - a.lastUpdated);
  }, [profiles, recentProjects, debtEntries, searchText]);

  const savedTargetCustomerNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of customerFolders) {
      if (!map.has(f.key)) map.set(f.key, f.displayName);
    }
    for (const d of debtEntries) {
      const k = normalizeCustomerKey(d.personName);
      if (k && !map.has(k)) map.set(k, d.personName.trim());
    }
    return Array.from(map.entries()).map(([key, displayName]) => ({ key, displayName }));
  }, [customerFolders, debtEntries]);

  const handleLinkCustomerToExisting = (sourceKey: string, targetName: string) => {
    const cleanTarget = targetName.trim();
    const targetKey = normalizeCustomerKey(cleanTarget);
    if (!sourceKey || !targetKey || sourceKey === targetKey) {
      setLinkingSource(null);
      return;
    }

    // 1. Re-tag matching projects
    renameCustomerInProjects(sourceKey, cleanTarget);
    onProjectsUpdated?.();

    // 2. Re-tag matching debt ledger entries
    const currentDebts = readDebtEntriesFromStorage();
    const nextDebts = currentDebts.map((d) =>
      normalizeCustomerKey(d.personName) === sourceKey ? { ...d, personName: cleanTarget } : d
    );
    try {
      localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify({ entries: nextDebts }));
    } catch {
      // ignore
    }
    setDebtEntries(nextDebts);

    // 3. Merge/clean profiles
    setProfiles((prev) => {
      const hasTarget = prev.some((p) => normalizeCustomerKey(p.nameAr) === targetKey);
      const sourceProf = prev.find((p) => normalizeCustomerKey(p.nameAr) === sourceKey);
      let next = prev.filter((p) => normalizeCustomerKey(p.nameAr) !== sourceKey);
      if (!hasTarget) {
        next = [
          {
            id: `cli_${Date.now()}`,
            nameAr: cleanTarget,
            phone: sourceProf?.phone ?? '',
            address: sourceProf?.address ?? '',
            notes: sourceProf?.notes ?? '',
            updatedAt: Date.now(),
          },
          ...next,
        ];
      }
      return next;
    });

    if (expandedKey === sourceKey) {
      setExpandedKey(targetKey);
    }
    setLinkingSource(null);
  };

  const openAddForm = () => {
    setEditingProfileId(null);
    setFormName('');
    setFormPhone('');
    setFormAddress('');
    setFormNotes('');
    setShowClientForm(true);
  };

  const openEditForm = (displayName: string, profile?: ClientProfileMeta) => {
    setEditingProfileId(profile?.id ?? null);
    setFormName(profile?.nameAr ?? displayName);
    setFormPhone(profile?.phone ?? '');
    setFormAddress(profile?.address ?? '');
    setFormNotes(profile?.notes ?? '');
    setShowClientForm(true);
  };

  const handleSaveClientProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    if (!cleanName) return;

    if (editingProfileId) {
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === editingProfileId
            ? {
                ...p,
                nameAr: cleanName,
                phone: formPhone.trim(),
                address: formAddress.trim(),
                notes: formNotes.trim(),
                updatedAt: Date.now(),
              }
            : p
        )
      );
    } else {
      const existingByKey = profiles.find(
        (p) => normalizeCustomerKey(p.nameAr) === normalizeCustomerKey(cleanName)
      );
      if (existingByKey) {
        setProfiles((prev) =>
          prev.map((p) =>
            p.id === existingByKey.id
              ? {
                  ...p,
                  nameAr: cleanName,
                  phone: formPhone.trim() || p.phone,
                  address: formAddress.trim() || p.address,
                  notes: formNotes.trim() || p.notes,
                  updatedAt: Date.now(),
                }
              : p
          )
        );
      } else {
        setProfiles((prev) => [
          {
            id: `cli_${Date.now()}`,
            nameAr: cleanName,
            phone: formPhone.trim(),
            address: formAddress.trim(),
            notes: formNotes.trim(),
            updatedAt: Date.now(),
          },
          ...prev,
        ]);
      }
    }
    setShowClientForm(false);
  };

  return (
    <div className="flex-1 overflow-y-auto p-3 sm:p-5 bg-[#eef5ff] dark:bg-[#181c22] text-slate-900 dark:text-slate-100">
      <div className="max-w-5xl mx-auto space-y-3">
        {/* Compact Icon-First Top Toolbar */}
        <div className="flex items-center justify-between gap-2 bg-white/95 dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] rounded-2xl px-3.5 py-2 shadow-xs">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-600/15 border border-blue-500/40 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Users className="w-4 h-4" />
            </div>
            <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              قائمة الزبائن
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setShowSearchBar((s) => !s);
                if (showSearchBar) setSearchText('');
              }}
              title="بحث عن زبون"
              className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors ${
                showSearchBar || searchText
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={openAddForm}
              title="إضافة زبون جديد"
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-blue-600 hover:bg-blue-500 text-white cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Toggleable Search Input */}
        {showSearchBar && (
          <div className="flex items-center gap-2 bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-xl px-3 py-2">
            <Search className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="ابحث باسم الزبون..."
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

        {/* Customers List: ONLY Name & Amounts + Link2 Icon beside Expand Arrow */}
        {customerFolders.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] text-center space-y-3">
            <UserCheck className="w-10 h-10 text-blue-500/70 mx-auto" />
            <div className="text-sm font-extrabold text-slate-900 dark:text-white">
              لا توجد أسماء زبائن محفوظة بعد
            </div>
            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة أول زبون</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {customerFolders.map((folder) => {
              const isExpanded = expandedKey === folder.key;

              return (
                <div
                  key={folder.key}
                  className="bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] rounded-2xl p-3 shadow-xs space-y-3"
                >
                  {/* Collapsed Row: ONLY Name + Monetary Amounts + Link2 Icon + Expand Arrow */}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedKey(isExpanded ? null : folder.key)}
                      className="flex-1 flex flex-wrap items-center justify-between gap-2 text-right min-w-0 cursor-pointer"
                    >
                      <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                        {folder.displayName}
                      </span>

                      <div className="flex items-center gap-3 font-mono-tech text-right shrink-0">
                        <div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            الأعمال
                          </div>
                          <div className="text-xs font-extrabold text-blue-700 dark:text-blue-300">
                            {folder.totalPointsAmount.toLocaleString('en-US')} د.ع
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            الدين
                          </div>
                          <div
                            className={`text-xs font-extrabold ${
                              folder.debtRemaining > 0
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : folder.debtRemaining < 0
                                ? 'text-rose-700 dark:text-rose-300'
                                : 'text-slate-500'
                            }`}
                          >
                            {folder.debtRemaining.toLocaleString('en-US')} د.ع
                          </div>
                        </div>
                      </div>
                    </button>

                    {/* Link Icon beside Expand Arrow */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setLinkingSource({ key: folder.key, displayName: folder.displayName })
                        }
                        title="ربط باسم زبون محفوظ سابقاً"
                        className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 hover:border-blue-500 cursor-pointer"
                      >
                        <Link2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedKey(isExpanded ? null : folder.key)}
                        title={isExpanded ? 'إغلاق حساب الزبون' : 'فتح حساب الزبون'}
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

                  {/* Expanded Account Panel */}
                  {isExpanded && (
                    <div className="pt-2.5 border-t border-blue-100 dark:border-[#303947] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                          {folder.profile?.phone && (
                            <span className="flex items-center gap-1 font-mono-tech">
                              <Phone className="w-3.5 h-3.5" /> {folder.profile.phone}
                            </span>
                          )}
                          {folder.profile?.address && (
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" /> {folder.profile.address}
                            </span>
                          )}
                          <span>
                            {folder.totalPoints} نقطة · {folder.totalRooms} غرف ·{' '}
                            {folder.totalCalcLoads} حمل
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditForm(folder.displayName, folder.profile)}
                            title="تعديل بيانات الزبون"
                            className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-600 dark:text-slate-300 hover:text-blue-600 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {folder.profile && (
                            <button
                              type="button"
                              onClick={() =>
                                setProfiles((prev) =>
                                  prev.filter((p) => p.id !== folder.profile?.id)
                                )
                              }
                              title="حذف بطاقة الزبون"
                              className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-500 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {folder.profile?.notes && (
                        <div className="text-xs bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl p-2 text-amber-900 dark:text-amber-200">
                          {folder.profile.notes}
                        </div>
                      )}

                      {/* Quick Launch New Calc Tagged to Customer */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLaunchNewForCustomer('points', folder.displayName)}
                          className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white border border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300 text-[11px] font-bold cursor-pointer transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                          <span>نقاط</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onLaunchNewForCustomer('ceiling', folder.displayName)}
                          className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white border border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300 text-[11px] font-bold cursor-pointer transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                          <span>سقف</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onLaunchNewForCustomer('calculator', folder.displayName)}
                          className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white border border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300 text-[11px] font-bold cursor-pointer transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                          <span>أسلاك</span>
                        </button>
                      </div>

                      {folder.projects.length === 0 ? (
                        <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-2">
                          لا توجد مشاريع محفوظة مرتبطة بهذا الاسم حتى الآن.
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {folder.projects.map((proj) => {
                            const badge = SECTION_BADGE_MAP[proj.section];
                            const secLabel = badge?.label ?? SECTION_NAMES_AR[proj.section];
                            return (
                              <SwipeableSavedProjectCard
                                key={proj.id}
                                project={proj}
                                compact
                                isFavorite={favoriteProjectIds.includes(proj.id)}
                                subtitle={`${secLabel} · ${proj.summaryAr}`}
                                onOpen={onOpenProject}
                                onToggleFavorite={(id) => onToggleFavoriteProject?.(id)}
                                onDelete={(p) => onDeleteProject(p.id)}
                              />
                            );
                          })}
                        </div>
                      )}

                      {folder.debts.length > 0 && (
                        <div className="pt-1 space-y-1">
                          <div className="text-[11px] font-extrabold text-blue-700 dark:text-blue-300 flex items-center gap-1">
                            <Wallet className="w-3.5 h-3.5" />
                            <span>القيود المالية المطابقة ({folder.debts.length}):</span>
                          </div>
                          {folder.debts.map((d) => {
                            const rem = Math.max(0, d.totalAmount - d.paidAmount);
                            return (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() => openEditDebtModal(d)}
                                title="اضغط لتعديل الدين"
                                className="w-full flex items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:border-blue-500 border border-blue-200 dark:border-[#303947] cursor-pointer text-right transition-colors"
                              >
                                <span className="truncate font-bold text-slate-900 dark:text-white">
                                  {d.projectOrReason}
                                </span>
                                <span className="flex items-center gap-2 shrink-0">
                                  <span className="font-mono-tech font-bold text-blue-700 dark:text-blue-300">
                                    متبقي: {rem.toLocaleString()} د.ع
                                  </span>
                                  <Edit3 className="w-3.5 h-3.5 text-slate-500" />
                                </span>
                              </button>
                            );
                          })}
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

      {/* Link Customer Name to Existing Saved Customer Name Modal */}
      {linkingSource && (
        <div
          onClick={() => setLinkingSource(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>ربط «{linkingSource.displayName}» باسم محفوظ</span>
              </h3>
              <button
                type="button"
                onClick={() => setLinkingSource(null)}
                className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {savedTargetCustomerNames.filter((t) => t.key !== linkingSource.key).length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-2">
                لا توجد أسماء أخرى محفوظة — أضف اسماً جديداً أدناه للربط به.
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto space-y-1.5">
                {savedTargetCustomerNames
                  .filter((t) => t.key !== linkingSource.key)
                  .map((target) => (
                    <button
                      key={target.key}
                      type="button"
                      onClick={() =>
                        handleLinkCustomerToExisting(linkingSource.key, target.displayName)
                      }
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white border border-blue-200 dark:border-[#303947] text-xs font-extrabold text-slate-900 dark:text-white cursor-pointer transition-colors"
                    >
                      <span>{target.displayName}</span>
                      <Link2 className="w-3.5 h-3.5 opacity-75" />
                    </button>
                  ))}
              </div>
            )}

            <div className="pt-2 border-t border-blue-100 dark:border-[#303947] flex items-center gap-1.5">
              <input
                type="text"
                value={newLinkName}
                onChange={(e) => setNewLinkName(e.target.value)}
                placeholder="إضافة اسم جديد للربط..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-xs font-bold text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={!newLinkName.trim()}
                onClick={() => {
                  const target = newLinkName.trim();
                  if (!target) return;
                  handleLinkCustomerToExisting(linkingSource.key, target);
                  setNewLinkName('');
                }}
                className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-45 text-white text-xs font-extrabold cursor-pointer shrink-0"
              >
                ربط
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Edit Customer Debt Modal */}
      {editingDebt && (
        <div
          onClick={() => setEditingDebt(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveEditedDebt}
            className="w-full max-w-sm bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                تعديل دين: {editingDebt.personName}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDebt(null)}
                className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 bg-[#f4f8ff] dark:bg-[#191f28] p-1 rounded-xl border border-blue-200 dark:border-[#303947]">
              <button
                type="button"
                onClick={() => setEditDebtDirection('receivable')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                  editDebtDirection === 'receivable'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                لي (أطلب الزبون)
              </button>
              <button
                type="button"
                onClick={() => setEditDebtDirection('payable')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                  editDebtDirection === 'payable'
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                عليّ
              </button>
            </div>

            <div className="flex items-center gap-1.5 bg-[#f4f8ff] dark:bg-[#191f28] p-1 rounded-xl border border-blue-200 dark:border-[#303947]">
              <button
                type="button"
                onClick={() => setEditDebtBilling('lump_sum')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                  editDebtBilling === 'lump_sum'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                بالمجمل
              </button>
              <button
                type="button"
                onClick={() => setEditDebtBilling('points')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                  editDebtBilling === 'points'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                بالنقاط
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                المشروع / السبب
                <input
                  type="text"
                  value={editDebtReason}
                  onChange={(e) => setEditDebtReason(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-bold"
                />
              </label>
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                المبلغ الكلي (د.ع)
                <div className="flex items-center gap-1 mt-1">
                  <input
                    type="number"
                    min={0}
                    value={editDebtTotal}
                    onChange={(e) => setEditDebtTotal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-mono-tech font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => appendThreeZeros(setEditDebtTotal, editDebtTotal)}
                    className="shrink-0 px-2.5 py-2 rounded-xl bg-blue-600/15 border border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300 font-mono-tech font-extrabold cursor-pointer"
                  >
                    000
                  </button>
                </div>
              </label>
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                الواصل / المدفوع (د.ع)
                <div className="flex items-center gap-1 mt-1">
                  <input
                    type="number"
                    min={0}
                    value={editDebtPaid}
                    onChange={(e) => setEditDebtPaid(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-mono-tech font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => appendThreeZeros(setEditDebtPaid, editDebtPaid)}
                    className="shrink-0 px-2.5 py-2 rounded-xl bg-blue-600/15 border border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300 font-mono-tech font-extrabold cursor-pointer"
                  >
                    000
                  </button>
                </div>
              </label>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
              >
                حفظ تعديل الدين
              </button>
              <button
                type="button"
                onClick={() => setEditingDebt(null)}
                className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-[#191f28] text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Client Profile Modal */}
      {showClientForm && (
        <div
          onClick={() => setShowClientForm(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveClientProfile}
            className="w-full max-w-sm bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                {editingProfileId ? 'تعديل بيانات الزبون' : 'إضافة زبون جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setShowClientForm(false)}
                className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                اسم الزبون الكامل *
                <input
                  type="text"
                  required
                  autoFocus
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="مثال: أبو علي / الحاج كريم"
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-bold"
                />
              </label>
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                رقم الهاتف
                <input
                  type="tel"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="077..."
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-mono-tech font-bold"
                />
              </label>
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                العنوان / الموقع
                <input
                  type="text"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  placeholder="المنطقة أو رقم الدار..."
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-bold"
                />
              </label>
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                ملاحظات العمل
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="ملاحظات إضافية..."
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-bold"
                />
              </label>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
              >
                حفظ الزبون
              </button>
              <button
                type="button"
                onClick={() => setShowClientForm(false)}
                className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-[#191f28] text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
