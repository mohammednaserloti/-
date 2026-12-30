import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cable,
  Calculator,
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Phone,
  Plus,
  QrCode,
  Search,
  Share2,
  StickyNote,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  getPdfOwnerHeaderLine,
  shareBlobNativeOrWeb,
  shareReportRowsPdf,
} from '../utils/exportHelpers';
import { IconActionButton } from './IconActionButton';
import { computeEntryPoints, DEFAULT_POINTS_CATALOG } from '../data/pointsCatalog';
import type { ElectricalFaultItem, FaultCategoryId, FaultSeverity } from '../types/faults';
import { FAULT_CATEGORIES } from '../types/faults';
import type { InventoryProjectLine, InventoryProjectList, InventoryUnit } from '../types/inventory';
import { NOTE_COLOR_META, type FieldNote, type NoteColorId } from '../types/notes';
import { ProjectPointEntry } from '../types/points';
import {
  NOTES_UPDATED_EVENT,
  loadCustomFaults,
  loadNotes,
  saveCustomFaults,
  saveNotes,
} from '../utils/notesFaultsStore';
import {
  CLIENT_PHOTOS_UPDATED_EVENT,
  ClientPhotoRecord,
  formatPhotoSize,
  listClientPhotos,
  retagClientPhotos,
  saveClientPhoto,
  softDeleteClientPhoto,
} from '../utils/clientPhotosDb';
import { stageItemForTrash } from '../utils/trashStaging';
import {
  AppSectionId,
  ClientProfileMeta,
  loadClientProfiles,
  normalizeCustomerKey,
  renameCustomerInProjects,
  saveClientProfiles,
  saveProjectToStore,
  SavedProjectMeta,
  SECTION_NAMES_AR,
} from '../utils/projectStore';
import {
  loadSectionFilterState,
  loadSectionScroll,
  saveSectionFilterState,
  saveSectionScroll,
} from '../utils/navStack';
import { useSubBackHandler } from '../utils/subBackRegistry';
import { AppSelect } from './AppSelect';
import { CeilingSavedPayload } from './CeilingPlanWorkspace';
import { DebtBillingMode, DebtDirection, DebtEntry } from './DebtLedgerWorkspace';
import { EngineeringCalcSavedPayload } from './EngineeringCalcWorkspace';
import { MultiShotCameraModal } from './MultiShotCameraModal';
import { SwipeableSavedProjectCard } from './SwipeableSavedProjectCard';
import { ClientHomeLinkModal, type ShareableClientItem } from './ClientHomeLinkModal';
import { subscribeElectricianLinks } from '../services/homeLinkService';
import type { ClientHomeLink } from '../types/homeLink';

interface ClientsWorkspaceProps {
  recentProjects: SavedProjectMeta[];
  favoriteProjectIds?: string[];
  onToggleFavoriteProject?: (projectId: string) => void;
  onOpenProject: (proj: SavedProjectMeta) => void;
  onOpenInventoryProject?: (inventoryId: string) => void;
  onLaunchNewForCustomer?: (section: AppSectionId, customerName: string) => void;
  onDeleteProject: (projectId: string) => void;
  onProjectsUpdated?: () => void;
  onFaultAdded?: (fault: ElectricalFaultItem) => void;
  onNoteAdded?: (note: FieldNote) => void;
  onEditNote?: (note: FieldNote) => void;
  onActiveClientChange?: (clientKey: string | null) => void;
  reloadNonce?: number;
  authUserUid?: string;
  electricianName?: string;
  electricianPhoto?: string;
  electricianPhone?: string;
  governorate?: string;
}

const LEDGER_STORAGE_KEY = 'electrician_debt_ledger_v1';
const INVENTORY_PROJECTS_KEY = 'electrician_inventory_projects_v1';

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

const readInventoryProjectsFromStorage = (): InventoryProjectList[] => {
  try {
    const raw = localStorage.getItem(INVENTORY_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InventoryProjectList[]) : [];
  } catch {
    return [];
  }
};

export const ClientsWorkspace: React.FC<ClientsWorkspaceProps> = ({
  recentProjects,
  favoriteProjectIds = [],
  onToggleFavoriteProject,
  onOpenProject,
  onOpenInventoryProject,
  onDeleteProject,
  onProjectsUpdated,
  onFaultAdded,
  onNoteAdded,
  onEditNote,
  onActiveClientChange,
  reloadNonce = 0,
  authUserUid,
  electricianName,
  electricianPhoto,
  electricianPhone,
  governorate,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const photoTargetRef = useRef<{ clientKey: string; customerName: string } | null>(null);

  const [profiles, setProfiles] = useState<ClientProfileMeta[]>(() => loadClientProfiles());
  const [debtEntries, setDebtEntries] = useState<DebtEntry[]>(() => readDebtEntriesFromStorage());
  const [inventoryList, setInventoryList] = useState<InventoryProjectList[]>(() =>
    readInventoryProjectsFromStorage()
  );
  const [customFaults, setCustomFaults] = useState<ElectricalFaultItem[]>(() => loadCustomFaults());
  const [notesList, setNotesList] = useState<FieldNote[]>(() => loadNotes());
  const [clientPhotos, setClientPhotos] = useState<ClientPhotoRecord[]>([]);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [photoBusyKey, setPhotoBusyKey] = useState<string | null>(null);
  const [zoomedPhoto, setZoomedPhoto] = useState<{
    record: ClientPhotoRecord;
    url: string;
    zoomed: boolean;
  } | null>(null);
  const [cameraModalTarget, setCameraModalTarget] = useState<{
    clientKey: string;
    customerName: string;
  } | null>(null);
  const [searchText, setSearchText] = useState(() =>
    loadSectionFilterState<string>('clients_search', '')
  );
  const [showSearchBar, setShowSearchBar] = useState(() =>
    loadSectionFilterState<boolean>('clients_show_search', false)
  );
  const [expandedKey, setExpandedKey] = useState<string | null>(() =>
    loadSectionFilterState<string | null>('clients_expanded_key', null)
  );
  const [quickMenuKey, setQuickMenuKey] = useState<string | null>(null);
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

  // Inline Quick Add Modals executed inside Clients page itself
  const [inlineAction, setInlineAction] = useState<{
    type: 'inventory' | 'debt' | 'fault' | 'points' | 'note';
    customerName: string;
  } | null>(null);

  // Inline Debt Add state
  const [newDebtDir, setNewDebtDir] = useState<DebtDirection>('receivable');
  const [newDebtBilling, setNewDebtBilling] = useState<DebtBillingMode>('lump_sum');
  const [newDebtReason, setNewDebtReason] = useState('');
  const [newDebtTotal, setNewDebtTotal] = useState('');
  const [newDebtPaid, setNewDebtPaid] = useState('');

  // Inline Inventory Add state
  const [newInvTitle, setNewInvTitle] = useState('');
  const [newInvMatName, setNewInvMatName] = useState('');
  const [newInvMatQty, setNewInvMatQty] = useState('1');
  const [newInvMatUnit, setNewInvMatUnit] = useState<InventoryUnit>('قطعة');
  const [newInvLines, setNewInvLines] = useState<InventoryProjectLine[]>([]);

  // Inline Note Add state
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteText, setNewNoteText] = useState('');
  const [newNoteColor, setNewNoteColor] = useState<NoteColorId>('blue');

  // Inline Fault Add state
  const [newFaultName, setNewFaultName] = useState('');
  const [newFaultCategory, setNewFaultCategory] = useState<FaultCategoryId>('breakers_panel');
  const [newFaultSeverity, setNewFaultSeverity] = useState<FaultSeverity>('medium');
  const [newFaultSymptoms, setNewFaultSymptoms] = useState('');
  const [newFaultTreatment, setNewFaultTreatment] = useState('');

  // Inline Points Add state
  const [newPointsPrice, setNewPointsPrice] = useState('5000');
  const [newPointsSearch, setNewPointsSearch] = useState('');
  const [newPointsDraft, setNewPointsDraft] = useState<
    { catalogId: string; nameAr: string; pointsPerUnit: number; qty: number }[]
  >([]);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2300);
  };

  // Client <-> Homeowner link state
  const [homeLinks, setHomeLinks] = useState<ClientHomeLink[]>([]);
  const [homeLinkTarget, setHomeLinkTarget] = useState<{
    key: string;
    displayName: string;
    items: ShareableClientItem[];
  } | null>(null);

  useEffect(() => {
    if (!authUserUid) {
      setHomeLinks([]);
      return;
    }
    return subscribeElectricianLinks(authUserUid, setHomeLinks);
  }, [authUserUid]);

  const homeLinkByClientKey = useMemo(() => {
    const map = new Map<string, ClientHomeLink>();
    for (const lnk of homeLinks) {
      if (lnk.clientKey && !map.has(lnk.clientKey)) {
        map.set(lnk.clientKey, lnk);
      }
    }
    return map;
  }, [homeLinks]);

  useSubBackHandler(Boolean(expandedKey), () => setExpandedKey(null));
  useSubBackHandler(Boolean(inlineAction), () => setInlineAction(null));
  useSubBackHandler(Boolean(quickMenuKey), () => setQuickMenuKey(null));
  useSubBackHandler(Boolean(editingDebt), () => setEditingDebt(null));
  useSubBackHandler(Boolean(linkingSource), () => setLinkingSource(null));
  useSubBackHandler(showClientForm, () => setShowClientForm(false));
  useSubBackHandler(Boolean(zoomedPhoto), () => setZoomedPhoto(null));
  useSubBackHandler(Boolean(cameraModalTarget), () => setCameraModalTarget(null));

  const openInlineAction = (
    type: 'inventory' | 'debt' | 'fault' | 'points' | 'note',
    customerName: string
  ) => {
    setQuickMenuKey(null);
    if (type === 'debt') {
      setNewDebtDir('receivable');
      setNewDebtBilling('lump_sum');
      setNewDebtReason('');
      setNewDebtTotal('');
      setNewDebtPaid('');
    } else if (type === 'inventory') {
      setNewInvTitle(`جرد - ${customerName}`);
      setNewInvMatName('');
      setNewInvMatQty('1');
      setNewInvMatUnit('قطعة');
      setNewInvLines([]);
    } else if (type === 'note') {
      setNewNoteTitle('');
      setNewNoteText('');
      setNewNoteColor('blue');
    } else if (type === 'fault') {
      setNewFaultName('');
      setNewFaultCategory('breakers_panel');
      setNewFaultSeverity('medium');
      setNewFaultSymptoms('');
      setNewFaultTreatment('');
    } else if (type === 'points') {
      setNewPointsSearch('');
      setNewPointsDraft([]);
    }
    setInlineAction({ type, customerName });
  };

  const handleSaveInlineDebt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineAction) return;
    const total = Math.max(0, Number(newDebtTotal) || 0);
    const paid =
      newDebtBilling === 'points'
        ? Math.max(0, Number(newDebtPaid) || 0)
        : Math.min(total, Math.max(0, Number(newDebtPaid) || 0));
    const finalTotal = newDebtBilling === 'points' ? Math.max(total, paid) : total;
    const entry: DebtEntry = {
      id: `debt_${Date.now()}`,
      personName: inlineAction.customerName,
      phone: '',
      direction: newDebtDir,
      billingMode: newDebtBilling,
      projectOrReason: newDebtReason.trim() || 'حساب عمل كهربائي',
      totalAmount: finalTotal,
      paidAmount: paid,
      date: new Date().toISOString().slice(0, 10),
      payments: paid > 0
        ? [
            {
              id: `pay_${Date.now()}`,
              amount: paid,
              date: new Date().toISOString().slice(0, 10),
              note: 'دفعة أولية',
            },
          ]
        : [],
    };
    const next = [entry, ...readDebtEntriesFromStorage()];
    try {
      localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify({ entries: next }));
    } catch {
      // ignore
    }
    setDebtEntries(next);
    setInlineAction(null);
    showToast('تم إضافة الدين داخل ملف الزبون');
  };

  const handleAddInlineInvMat = () => {
    const clean = newInvMatName.trim();
    if (!clean) return;
    const qty = Math.max(1, Number(newInvMatQty) || 1);
    setNewInvLines((prev) => [
      {
        id: `cli_inv_ln_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: clean,
        category: 'wires',
        unit: newInvMatUnit,
        baseQty: qty,
        wastePercentApplied: 0,
        finalQty: qty,
        disbursedQty: 0,
        source: 'manual',
      },
      ...prev,
    ]);
    setNewInvMatName('');
    setNewInvMatQty('1');
  };

  const handleSaveInlineInventory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineAction) return;
    const pendingLine = newInvMatName.trim()
      ? [
          {
            id: `cli_inv_ln_${Date.now()}`,
            name: newInvMatName.trim(),
            category: 'wires' as const,
            unit: newInvMatUnit,
            baseQty: Math.max(1, Number(newInvMatQty) || 1),
            wastePercentApplied: 0,
            finalQty: Math.max(1, Number(newInvMatQty) || 1),
            disbursedQty: 0,
            source: 'manual' as const,
          },
        ]
      : [];
    const created: InventoryProjectList = {
      id: `inv_proj_${Date.now()}`,
      projectName: newInvTitle.trim() || `جرد - ${inlineAction.customerName}`,
      customerName: inlineAction.customerName,
      wastePercent: 0,
      lines: [...pendingLine, ...newInvLines],
      updatedAt: new Date().toISOString(),
    };
    const next = [created, ...readInventoryProjectsFromStorage()];
    try {
      localStorage.setItem(INVENTORY_PROJECTS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setInventoryList(next);
    setInlineAction(null);
    showToast('انحفظ الجرد بملف الزبون');
  };

  const handleSaveInlineNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineAction) return;
    const cleanText = newNoteText.trim();
    const cleanTitle = newNoteTitle.trim();
    if (!cleanText && !cleanTitle) {
      showToast('اكتب نص الملاحظة أولاً');
      return;
    }
    const nowIso = new Date().toISOString();
    const note: FieldNote = {
      id: `note_cli_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      type: 'text',
      title: cleanTitle || undefined,
      text: cleanText || cleanTitle,
      color: newNoteColor,
      tags: ['#زبون'],
      clientName: inlineAction.customerName,
      pinned: false,
      done: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    if (onNoteAdded) {
      onNoteAdded(note);
    } else {
      const next = [note, ...loadNotes()];
      saveNotes(next);
    }
    setNotesList((prev) => [note, ...prev.filter((n) => n.id !== note.id)]);
    setInlineAction(null);
    showToast('انحفظت الملاحظة بملف الزبون');
  };

  const saveMultipleClientPhotos = async (
    target: { clientKey: string; customerName: string },
    files: File[]
  ) => {
    if (files.length === 0) return;
    setPhotoBusyKey(target.clientKey);
    const savedList: ClientPhotoRecord[] = [];
    let failedCount = 0;

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        try {
          const saved = await saveClientPhoto({
            clientKey: target.clientKey,
            customerName: target.customerName,
            label: `صورة ${target.customerName}`,
            file,
          });
          savedList.push(saved);
        } catch {
          failedCount += 1;
        }
      }
      if (savedList.length > 0) {
        const totalBytes = savedList.reduce((sum, r) => sum + r.sizeBytes, 0);
        setClientPhotos((prev) => {
          const ids = new Set(savedList.map((r) => r.id));
          return [...savedList.reverse(), ...prev.filter((p) => !ids.has(p.id))];
        });
        showToast(
          savedList.length === 1
            ? `انحفظت الصورة مضغوطة (${formatPhotoSize(totalBytes)})`
            : `انحفظت ${savedList.length} صور مضغوطة (${formatPhotoSize(totalBytes)})${
                failedCount > 0 ? ` — تعذر ${failedCount}` : ''
              }`
        );
      } else {
        showToast('ما گدرنا نحفظ الصور المختارة');
      }
    } finally {
      setPhotoBusyKey(null);
    }
  };

  const triggerPhotoPicker = (
    source: 'camera' | 'gallery',
    clientKey: string,
    customerName: string
  ) => {
    setQuickMenuKey(null);
    if (source === 'camera') {
      setCameraModalTarget({ clientKey, customerName });
      return;
    }
    photoTargetRef.current = { clientKey, customerName };
    const input = galleryInputRef.current;
    if (input) {
      input.value = '';
      input.click();
    }
  };

  const triggerNativeCameraFallback = (target: { clientKey: string; customerName: string }) => {
    setCameraModalTarget(null);
    photoTargetRef.current = target;
    const input = cameraInputRef.current;
    if (input) {
      input.value = '';
      input.click();
    }
  };

  const handlePhotoFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    const target = photoTargetRef.current;
    photoTargetRef.current = null;
    if (files.length === 0 || !target) return;

    await saveMultipleClientPhotos(target, files);
  };

  const handleDownloadPhoto = (record: ClientPhotoRecord, url: string) => {
    const ext = record.mimeType.includes('webp') ? 'webp' : 'jpg';
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(record.customerName || 'client').replace(/\s+/g, '_')}_${record.createdAt}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('تم تنزيل الصورة');
  };

  const handleSharePhoto = async (record: ClientPhotoRecord, _url: string) => {
    const ext = record.mimeType.includes('webp') ? 'webp' : 'jpg';
    const safeName = `${(record.customerName || 'client').replace(/\s+/g, '_')}_${record.createdAt}.${ext}`;
    const res = await shareBlobNativeOrWeb(
      record.blob,
      safeName,
      record.mimeType || 'image/jpeg',
      record.label || record.customerName,
      `صورة ملف الزبون: ${record.customerName}`,
      true,
      'system'
    );
    if (res === 'downloaded') {
      showToast('تم تنزيل الصورة للمشاركة');
    }
  };

  const handleDeletePhotoToTrash = async (record: ClientPhotoRecord) => {
    try {
      const meta = await softDeleteClientPhoto(record.id);
      if (!meta) return;
      stageItemForTrash({
        originalId: meta.id,
        itemName: meta.label || 'صورة زبون',
        itemType: 'client_photo',
        sourceSection: 'clients',
        locationLabel: meta.customerName,
        payload: meta,
      });
      setClientPhotos((prev) => prev.filter((p) => p.id !== record.id));
      if (zoomedPhoto?.record.id === record.id) {
        setZoomedPhoto(null);
      }
      showToast('تم نقل الصورة إلى سلة المحذوفات');
    } catch {
      showToast('تعذر نقل الصورة للسلة');
    }
  };

  const handleSaveInlineFault = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineAction || !newFaultName.trim()) return;
    const fault: ElectricalFaultItem = {
      id: `fault_cli_${Date.now()}`,
      name: newFaultName.trim(),
      category: newFaultCategory,
      severity: newFaultSeverity,
      symptoms: newFaultSymptoms.trim() || 'عطل مسجل لدى الزبون',
      causes: ['بحاجة فحص ميداني'],
      inspectionSteps: ['فصل القاطع الرئيسي وفحص الدائرة'],
      treatment: newFaultTreatment.trim() ? [newFaultTreatment.trim()] : ['إصلاح أو استبدال الجزء التالف'],
      tools: ['أفوميتر', 'فاحص'],
      estimatedTime: '30 دقيقة',
      preventionTip: 'التأكد من جودة الربط والحماية',
      isCustom: true,
      projectName: inlineAction.customerName,
      createdAt: new Date().toISOString(),
    };
    if (onFaultAdded) {
      onFaultAdded(fault);
    } else {
      const next = [fault, ...loadCustomFaults()];
      saveCustomFaults(next);
    }
    setCustomFaults((prev) => [fault, ...prev]);
    setInlineAction(null);
    showToast('تم تسجيل العطل داخل ملف الزبون');
  };

  const handleSaveInlinePoints = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineAction || newPointsDraft.length === 0) return;
    const pointPrice = Math.max(0, Number(newPointsPrice) || 5000);
    const entries: ProjectPointEntry[] = newPointsDraft.map((item, idx) => ({
      id: `pt_cli_${Date.now()}_${idx}`,
      number: idx + 1,
      catalogId: item.catalogId,
      nameAr: item.nameAr,
      unit: 'count',
      unitStep: 1,
      selectedPointsPerUnit: item.pointsPerUnit,
      quantity: item.qty,
      heightMeters: 3,
      location: inlineAction.customerName,
      isAgreedByContract: false,
    }));
    const totalPts = entries.reduce(
      (sum, en) =>
        sum + computeEntryPoints(en.quantity, en.unitStep, en.selectedPointsPerUnit, en.heightMeters),
      0
    );
    const totalMoney = Math.round(totalPts * pointPrice);
    const saved: SavedProjectMeta = {
      id: `proj_pts_${Date.now()}`,
      section: 'points',
      nameAr: `نقاط - ${inlineAction.customerName}`,
      customerName: inlineAction.customerName,
      updatedAt: Date.now(),
      summaryAr: `${totalPts.toFixed(1)} نقطة · ${totalMoney.toLocaleString('en-US')} د.ع`,
      payload: {
        title: `نقاط - ${inlineAction.customerName}`,
        pointPrice,
        entries,
      },
    };
    saveProjectToStore(saved);
    onProjectsUpdated?.();
    setInlineAction(null);
    showToast('انحفظ كشف النقاط بملف الزبون');
  };

  const handleDeleteInventoryFromClient = (invId: string) => {
    const next = readInventoryProjectsFromStorage().filter((x) => x.id !== invId);
    try {
      localStorage.setItem(INVENTORY_PROJECTS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setInventoryList(next);
    showToast('تم حذف ملف الجرد');
  };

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
    saveSectionFilterState('clients_search', searchText);
  }, [searchText]);

  useEffect(() => {
    saveSectionFilterState('clients_show_search', showSearchBar);
  }, [showSearchBar]);

  useEffect(() => {
    saveSectionFilterState('clients_expanded_key', expandedKey);
    onActiveClientChange?.(expandedKey);
  }, [expandedKey, onActiveClientChange]);

  useEffect(() => {
    let active = true;
    const loadPhotos = () => {
      void listClientPhotos().then((rows) => {
        if (active) setClientPhotos(rows);
      });
    };
    const refresh = () => {
      setDebtEntries(readDebtEntriesFromStorage());
      setInventoryList(readInventoryProjectsFromStorage());
      setCustomFaults(loadCustomFaults());
      setNotesList(loadNotes());
      setProfiles(loadClientProfiles());
      loadPhotos();
    };
    const syncNotes = () => {
      setNotesList(loadNotes());
    };
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener(CLIENT_PHOTOS_UPDATED_EVENT, loadPhotos);
    window.addEventListener(NOTES_UPDATED_EVENT, syncNotes);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
      window.removeEventListener(CLIENT_PHOTOS_UPDATED_EVENT, loadPhotos);
      window.removeEventListener(NOTES_UPDATED_EVENT, syncNotes);
    };
  }, [reloadNonce]);

  useEffect(() => {
    const nextUrls: Record<string, string> = {};
    for (const p of clientPhotos) {
      nextUrls[p.id] = URL.createObjectURL(p.blob);
    }
    setPhotoUrls(nextUrls);
    return () => {
      for (const u of Object.values(nextUrls)) {
        URL.revokeObjectURL(u);
      }
    };
  }, [clientPhotos]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = loadSectionScroll('clients_list');
    }
  }, []);

  // Automatically group saved projects + inventories + faults + manual profiles + matching debts
  const customerFolders = useMemo(() => {
    interface FolderAccumulator {
      key: string;
      displayName: string;
      profile?: ClientProfileMeta;
      projects: SavedProjectMeta[];
      inventories: InventoryProjectList[];
      faults: ElectricalFaultItem[];
      notes: FieldNote[];
      photos: ClientPhotoRecord[];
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
        inventories: [],
        faults: [],
        notes: [],
        photos: [],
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
          inventories: [],
          faults: [],
          notes: [],
          photos: [],
          debts: [],
          lastUpdated: proj.updatedAt || 0,
        });
      }
    }

    // Group saved inventory files linked to this customer!
    for (const inv of inventoryList) {
      const rawName = inv.customerName?.trim() || '';
      if (!rawName) continue;
      const key = normalizeCustomerKey(rawName);
      if (!key) continue;
      const ts = new Date(inv.updatedAt).getTime() || 0;
      const existing = map.get(key);
      if (existing) {
        existing.inventories.push(inv);
        existing.lastUpdated = Math.max(existing.lastUpdated, ts);
      } else {
        map.set(key, {
          key,
          displayName: rawName,
          projects: [],
          inventories: [inv],
          faults: [],
          notes: [],
          photos: [],
          debts: [],
          lastUpdated: ts,
        });
      }
    }

    // Group custom faults linked to this customer!
    for (const flt of customFaults) {
      const rawName = flt.projectName?.trim() || '';
      if (!rawName) continue;
      const key = normalizeCustomerKey(rawName);
      if (!key) continue;
      const existing = map.get(key);
      if (existing) {
        existing.faults.push(flt);
      }
    }

    // Group notes linked to this customer!
    for (const note of notesList) {
      const rawName = note.clientName?.trim() || note.projectName?.trim() || '';
      if (!rawName) continue;
      const key = normalizeCustomerKey(rawName);
      if (!key) continue;
      const existing = map.get(key);
      if (existing && !existing.notes.some((item) => item.id === note.id)) {
        existing.notes.push(note);
        const ts = new Date(note.updatedAt).getTime() || 0;
        existing.lastUpdated = Math.max(existing.lastUpdated, ts);
      }
    }

    // Group photos stored in IndexedDB for this customer!
    for (const photo of clientPhotos) {
      const existing = map.get(photo.clientKey);
      if (existing) {
        existing.photos.push(photo);
        existing.lastUpdated = Math.max(existing.lastUpdated, photo.createdAt || 0);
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
  }, [profiles, recentProjects, inventoryList, customFaults, notesList, clientPhotos, debtEntries, searchText]);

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

    // 2b. Re-tag matching inventory lists
    const currentInvs = readInventoryProjectsFromStorage();
    const nextInvs = currentInvs.map((inv) =>
      normalizeCustomerKey(inv.customerName) === sourceKey
        ? { ...inv, customerName: cleanTarget }
        : inv
    );
    try {
      localStorage.setItem(INVENTORY_PROJECTS_KEY, JSON.stringify(nextInvs));
    } catch {
      // ignore
    }
    setInventoryList(nextInvs);

    // 2c. Re-tag matching notes
    const currentNotes = loadNotes();
    const nextNotes = currentNotes.map((n) => {
      const clientMatches = n.clientName ? normalizeCustomerKey(n.clientName) === sourceKey : false;
      const legacyProjMatches = n.projectName
        ? normalizeCustomerKey(n.projectName) === sourceKey
        : false;
      if (!clientMatches && !legacyProjMatches) return n;
      return {
        ...n,
        clientName:
          clientMatches || (!n.clientName && legacyProjMatches) ? cleanTarget : n.clientName,
        projectName: legacyProjMatches ? cleanTarget : n.projectName,
        updatedAt: new Date().toISOString(),
      };
    });
    saveNotes(nextNotes);
    setNotesList(nextNotes);

    // 2d. Re-tag matching IndexedDB photos
    void retagClientPhotos(sourceKey, targetKey, cleanTarget);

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
    <div
      ref={scrollRef}
      onScroll={(e) => saveSectionScroll('clients_list', e.currentTarget.scrollTop)}
      className="flex-1 overflow-y-auto p-3 sm:p-5 pb-24 bg-[#eef5ff] dark:bg-[#000000] text-slate-900 dark:text-slate-100"
    >
      <div className="max-w-5xl mx-auto space-y-3">
        {/* Compact Icon-First Top Toolbar */}
        <div className="flex items-center justify-between gap-2 bg-white/95 dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl px-3.5 py-2 shadow-xs">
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
                  ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
                  : 'bg-white dark:bg-[#121215] border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={openAddForm}
              title="إضافة زبون جديد"
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-cyan-600 hover:bg-cyan-500 border border-cyan-500 text-white cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Toggleable Search Input */}
        {showSearchBar && (
          <div className="flex items-center gap-2 bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-xl px-3 py-2">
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
          <div className="p-8 rounded-2xl bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] text-center space-y-3">
            <UserCheck className="w-10 h-10 text-blue-500/70 mx-auto" />
            <div className="text-sm font-extrabold text-slate-900 dark:text-white">
              ماكو أسماء زبائن محفوظة بعد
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
                  className="bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl p-3 shadow-xs space-y-3"
                >
                  {/* Collapsed Row: ONLY Name + Monetary Amounts + Link2 Icon + Expand Arrow */}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedKey(isExpanded ? null : folder.key)}
                      className="flex-1 flex flex-wrap items-center justify-between gap-2 text-right min-w-0 cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                          {folder.displayName}
                        </span>
                        {(() => {
                          const lnk = homeLinkByClientKey.get(folder.key);
                          if (!lnk) return null;
                          const label =
                            lnk.status === 'linked'
                              ? 'مرتبط'
                              : lnk.status === 'pending'
                              ? 'بانتظار'
                              : lnk.status === 'disconnected'
                              ? 'مفصول'
                              : '';
                          if (!label) return null;
                          const cls =
                            lnk.status === 'linked'
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                              : lnk.status === 'pending'
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                              : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700';
                          return (
                            <span className={`px-1.5 py-0.5 rounded-md border text-[9.5px] font-extrabold shrink-0 ${cls}`}>
                              {label}
                            </span>
                          );
                        })()}
                      </div>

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
                      <IconActionButton
                        icon={<MessageCircle className="w-5 h-5" />}
                        label="مشاركة ملف الزبون PDF عبر واتساب"
                        variant="save"
                        onClick={() => {
                          const ownerHeader = getPdfOwnerHeaderLine();
                          const rows: { label: string; value: string }[] = [
                            { label: 'اسم الزبون', value: folder.displayName },
                            { label: 'الهاتف', value: folder.profile?.phone || '-' },
                            { label: 'العنوان', value: folder.profile?.address || '-' },
                            { label: 'عدد الملفات', value: `${folder.projects.length}` },
                            { label: 'مجموع النقاط', value: `${folder.totalPoints}` },
                            { label: 'قوائم الجرد', value: `${folder.inventories.length}` },
                            { label: 'صافي الحساب', value: `${Math.round(folder.combinedAmount).toLocaleString()} د.ع` },
                          ];
                          void shareReportRowsPdf(
                            `ملف الزبون — ${folder.displayName}`,
                            ownerHeader,
                            rows,
                            [
                              { label: 'النقاط', value: `${folder.totalPoints}`, tone: 'blue' },
                              { label: 'الأحمال', value: `${folder.totalCalcLoads}`, tone: 'amber' },
                              { label: 'الرصيد', value: `${Math.round(folder.combinedAmount).toLocaleString()}`, tone: 'emerald' },
                            ],
                            false
                          );
                        }}
                      />

                      <IconActionButton
                        icon={<QrCode className="w-5 h-5" />}
                        label="ربط الزبون بصاحب البيت"
                        variant={homeLinkByClientKey.get(folder.key)?.status === 'linked' ? 'save' : 'primary'}
                        onClick={() => {
                          if (!authUserUid) {
                            showToast('سجّل الدخول أولاً لربط الزبون بصاحب البيت');
                            return;
                          }
                          const shareItems: ShareableClientItem[] = [];
                          for (const proj of folder.projects) {
                            const isPlan = proj.section === 'ceiling' || proj.section === 'circuits' || proj.section === 'plc' || proj.section === 'solar';
                            shareItems.push({
                              id: `proj_${proj.id}`,
                              itemType: isPlan ? 'plan' : 'work',
                              title: proj.nameAr,
                              summary: proj.summaryAr || SECTION_NAMES_AR[proj.section] || '',
                              date: new Date(proj.updatedAt || Date.now()).toISOString().slice(0, 10),
                              hasPriceOrDebt: proj.section === 'points',
                            });
                          }
                          for (const inv of folder.inventories) {
                            shareItems.push({
                              id: `inv_${inv.id}`,
                              itemType: 'materials',
                              title: inv.projectName,
                              summary: `قائمة مواد تحتوي ${inv.lines.length} عنصر`,
                              date: (inv.updatedAt || '').slice(0, 10),
                              lines: inv.lines.map((l) => ({
                                name: l.name,
                                qty: l.finalQty,
                                unit: l.unit,
                              })),
                            });
                          }
                          for (const d of folder.debts) {
                            shareItems.push({
                              id: `invdebt_${d.id}`,
                              itemType: 'invoice',
                              title: d.projectOrReason || 'فاتورة عمل',
                              summary: `فاتورة / كشف حساب: ${d.projectOrReason || ''}`,
                              date: d.date,
                              hasPriceOrDebt: true,
                              amountIqd: d.totalAmount,
                              paidAmountIqd: d.paidAmount,
                              remainingAmountIqd: Math.max(0, d.totalAmount - d.paidAmount),
                            });
                          }
                          for (const flt of folder.faults) {
                            shareItems.push({
                              id: `flt_${flt.id}`,
                              itemType: 'work',
                              title: flt.name,
                              summary: `${flt.symptoms || ''}${flt.treatment?.length ? `\nالحل: ${flt.treatment.join(' • ')}` : ''}`,
                              date: (flt.createdAt || '').slice(0, 10),
                            });
                          }
                          setHomeLinkTarget({
                            key: folder.key,
                            displayName: folder.displayName,
                            items: shareItems,
                          });
                        }}
                      />

                      <IconActionButton
                        icon={<Link2 className="w-5 h-5" />}
                        label="ربط باسم زبون محفوظ سابقاً"
                        variant="neutral"
                        onClick={() =>
                          setLinkingSource({ key: folder.key, displayName: folder.displayName })
                        }
                      />

                      <IconActionButton
                        icon={
                          isExpanded ? (
                            <ChevronUp className="w-5 h-5" />
                          ) : (
                            <ChevronDown className="w-5 h-5" />
                          )
                        }
                        label={isExpanded ? 'إغلاق حساب الزبون' : 'فتح حساب الزبون'}
                        variant={isExpanded ? 'primary' : 'neutral'}
                        onClick={() => setExpandedKey(isExpanded ? null : folder.key)}
                      />
                    </div>
                  </div>

                  {/* Expanded Account Panel */}
                  {isExpanded && (
                    <div className="pt-2.5 border-t border-blue-100 dark:border-[#26262b] space-y-2.5">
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

                        <div className="flex items-center gap-1.5">
                          <IconActionButton
                            icon={<Edit3 className="w-4 h-4" />}
                            label="تعديل بيانات الزبون"
                            variant="neutral"
                            onClick={() => openEditForm(folder.displayName, folder.profile)}
                          />
                          {folder.profile && (
                            <IconActionButton
                              icon={<Trash2 className="w-4 h-4" />}
                              label="حذف بطاقة الزبون"
                              variant="delete"
                              onClick={() =>
                                setProfiles((prev) =>
                                  prev.filter((p) => p.id !== folder.profile?.id)
                                )
                              }
                            />
                          )}
                        </div>
                      </div>

                      {folder.profile?.notes && (
                        <div className="text-xs bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl p-2 text-amber-900 dark:text-amber-200">
                          {folder.profile.notes}
                        </div>
                      )}

                      {/* Requirement 1: Single "+" icon button opening compact in-page menu */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-600 dark:text-slate-300">
                            إضافة داخل ملف الزبون
                          </span>
                          <IconActionButton
                            icon={<Plus className="w-5 h-5" />}
                            label="إضافة داخل ملف الزبون"
                            variant="primary"
                            size="lg"
                            onClick={() =>
                              setQuickMenuKey(quickMenuKey === folder.key ? null : folder.key)
                            }
                          />
                        </div>
                        {quickMenuKey === folder.key && (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] animate-popover-in">
                            <button
                              type="button"
                              onClick={() => openInlineAction('inventory', folder.displayName)}
                              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] hover:border-blue-500 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                            >
                              <Package className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                              <span>إضافة جرد</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openInlineAction('debt', folder.displayName)}
                              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] hover:border-emerald-500 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                            >
                              <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span>دين</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openInlineAction('fault', folder.displayName)}
                              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] hover:border-amber-500 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                            >
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              <span>عطل</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openInlineAction('points', folder.displayName)}
                              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] hover:border-rose-500 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                            >
                              <Calculator className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              <span>نقاط</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openInlineAction('note', folder.displayName)}
                              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] hover:border-indigo-500 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                            >
                              <StickyNote className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                              <span>ملاحظة</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                triggerPhotoPicker('camera', folder.key, folder.displayName)
                              }
                              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] hover:border-purple-500 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                            >
                              <Camera className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                              <span>كاميرا</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                triggerPhotoPicker('gallery', folder.key, folder.displayName)
                              }
                              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] hover:border-teal-500 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span>معرض</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Linked Client Photos (Compressed in IndexedDB) */}
                      {(folder.photos.length > 0 || photoBusyKey === folder.key) && (
                        <div className="pt-1 space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] font-extrabold text-purple-700 dark:text-purple-300">
                            <span className="flex items-center gap-1">
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>صور الزبون ({folder.photos.length}):</span>
                            </span>
                            {photoBusyKey === folder.key && (
                              <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">
                                دتضغط وتنحفظ الصورة...
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                            {folder.photos.map((photo) => {
                              const url = photoUrls[photo.id];
                              if (!url) return null;
                              return (
                                <div
                                  key={photo.id}
                                  className="rounded-xl overflow-hidden bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] flex flex-col"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setZoomedPhoto({ record: photo, url, zoomed: false })
                                    }
                                    aria-label="تكبير الصورة"
                                    className="relative aspect-square w-full overflow-hidden cursor-pointer group"
                                  >
                                    <img
                                      src={url}
                                      alt={photo.label}
                                      loading="lazy"
                                      className="w-full h-full object-cover"
                                    />
                                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/60 text-white text-[9px] font-mono-tech font-bold">
                                      {formatPhotoSize(photo.sizeBytes)}
                                    </span>
                                  </button>
                                  <div className="flex items-center justify-around py-1 bg-white dark:bg-[#121215] border-t border-blue-100 dark:border-[#26262b]">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setZoomedPhoto({ record: photo, url, zoomed: false })
                                      }
                                      aria-label="تكبير"
                                      title="تكبير"
                                      className="p-1 text-slate-600 dark:text-slate-300 hover:text-blue-600 cursor-pointer"
                                    >
                                      <ZoomIn className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleSharePhoto(photo, url)}
                                      aria-label="مشاركة"
                                      title="مشاركة"
                                      className="p-1 text-slate-600 dark:text-slate-300 hover:text-emerald-600 cursor-pointer"
                                    >
                                      <Share2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleDeletePhotoToTrash(photo)}
                                      aria-label="حذف للسلة"
                                      title="حذف للسلة"
                                      className="p-1 text-slate-500 hover:text-red-500 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Linked Inventories (Requirement 2) */}
                      {folder.inventories.length > 0 && (
                        <div className="pt-1 space-y-1">
                          <div className="text-[11px] font-extrabold text-blue-700 dark:text-blue-300 flex items-center gap-1">
                            <Package className="w-3.5 h-3.5" />
                            <span>ملفات جرد المواد المرتبطة ({folder.inventories.length}):</span>
                          </div>
                          {folder.inventories.map((inv) => (
                            <div
                              key={inv.id}
                              className="flex items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b]"
                            >
                              <button
                                type="button"
                                onClick={() => onOpenInventoryProject?.(inv.id)}
                                className="flex-1 min-w-0 text-right cursor-pointer"
                              >
                                <div className="font-bold text-slate-900 dark:text-white truncate">
                                  {inv.projectName}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                  {inv.lines.length} مادة
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteInventoryFromClient(inv.id)}
                                title="حذف الجرد"
                                className="p-1 text-slate-400 hover:text-red-500 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Linked Notes */}
                      {folder.notes.length > 0 && (
                        <div className="pt-1 space-y-1">
                          <div className="text-[11px] font-extrabold text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                            <StickyNote className="w-3.5 h-3.5" />
                            <span>ملاحظات الزبون ({folder.notes.length}):</span>
                          </div>
                          {folder.notes.map((nt) => {
                            const meta = NOTE_COLOR_META[nt.color] ?? NOTE_COLOR_META.blue;
                            return (
                              <button
                                key={nt.id}
                                type="button"
                                onClick={() => onEditNote?.(nt)}
                                disabled={!onEditNote}
                                title={onEditNote ? 'فتح وتعديل الملاحظة' : undefined}
                                className={`w-full text-right text-xs px-2.5 py-1.5 rounded-lg border transition-all ${meta.cardTint} ${meta.borderTint} ${
                                  onEditNote ? 'hover:shadow-sm active:scale-[0.99] cursor-pointer' : ''
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-slate-900 dark:text-white truncate">
                                    {nt.title || 'ملاحظة'}
                                  </span>
                                  <span className="flex items-center gap-1.5 shrink-0">
                                    {onEditNote && (
                                      <Edit3 className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                                    )}
                                    <span className={`w-2 h-2 rounded-full ${meta.dotBg}`} />
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-700 dark:text-slate-300 line-clamp-2 whitespace-pre-line">
                                  {nt.text}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Linked Faults */}
                      {folder.faults.length > 0 && (
                        <div className="pt-1 space-y-1">
                          <div className="text-[11px] font-extrabold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>الأعطال المسجلة ({folder.faults.length}):</span>
                          </div>
                          {folder.faults.map((flt) => (
                            <div
                              key={flt.id}
                              className="text-xs px-2.5 py-1.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/60"
                            >
                              <div className="font-bold text-slate-900 dark:text-white">
                                {flt.name}
                              </div>
                              <div className="text-[10px] text-slate-600 dark:text-slate-400 truncate">
                                {flt.symptoms}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {folder.projects.length === 0 &&
                      folder.inventories.length === 0 &&
                      folder.faults.length === 0 &&
                      folder.notes.length === 0 &&
                      folder.photos.length === 0 ? (
                        <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-2">
                          ماكو مشاريع محفوظة مربوطة بهالاسم بعد.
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
                                className="w-full flex items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:border-blue-500 border border-blue-200 dark:border-[#26262b] cursor-pointer text-right transition-colors"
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

      {/* Client <-> Homeowner Link Modal */}
      {homeLinkTarget && (
        <ClientHomeLinkModal
          clientKey={homeLinkTarget.key}
          clientName={homeLinkTarget.displayName}
          existingLink={homeLinkByClientKey.get(homeLinkTarget.key) || null}
          electricianName={electricianName || 'كهربائي'}
          electricianPhoto={electricianPhoto}
          electricianPhone={electricianPhone}
          governorate={governorate}
          items={homeLinkTarget.items}
          onClose={() => setHomeLinkTarget(null)}
          onNotify={showToast}
        />
      )}

      {/* Link Customer Name to Existing Saved Customer Name Modal */}
      {linkingSource && (
        <div
          onClick={() => setLinkingSource(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>ربط «{linkingSource.displayName}» باسم محفوظ</span>
              </h3>
              <button
                type="button"
                onClick={() => setLinkingSource(null)}
                className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {savedTargetCustomerNames.filter((t) => t.key !== linkingSource.key).length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-2">
                ماكو أسماء ثانية محفوظة — ضيف اسم جديد جوه للربط بيه.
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
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-600 hover:text-white border border-blue-200 dark:border-[#26262b] text-xs font-extrabold text-slate-900 dark:text-white cursor-pointer transition-colors"
                    >
                      <span>{target.displayName}</span>
                      <Link2 className="w-3.5 h-3.5 opacity-75" />
                    </button>
                  ))}
              </div>
            )}

            <div className="pt-2 border-t border-blue-100 dark:border-[#26262b] flex items-center gap-1.5">
              <input
                type="text"
                value={newLinkName}
                onChange={(e) => setNewLinkName(e.target.value)}
                placeholder="إضافة اسم جديد للربط..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-xs font-bold text-slate-900 dark:text-white"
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
            className="w-full max-w-sm bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                تعديل دين: {editingDebt.personName}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDebt(null)}
                className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 bg-[#f4f8ff] dark:bg-[#0c0c0f] p-1 rounded-xl border border-blue-200 dark:border-[#26262b]">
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

            <div className="flex items-center gap-1.5 bg-[#f4f8ff] dark:bg-[#0c0c0f] p-1 rounded-xl border border-blue-200 dark:border-[#26262b]">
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
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-bold"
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
                    className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-mono-tech font-bold"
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
                    className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-mono-tech font-bold"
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
                className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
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
            className="w-full max-w-sm bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                {editingProfileId ? 'تعديل بيانات الزبون' : 'إضافة زبون جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setShowClientForm(false)}
                className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300 cursor-pointer"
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
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-bold"
                />
              </label>
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                رقم الهاتف
                <input
                  type="tel"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="077..."
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-mono-tech font-bold"
                />
              </label>
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                العنوان / الموقع
                <input
                  type="text"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  placeholder="المنطقة أو رقم الدار..."
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-bold"
                />
              </label>
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                ملاحظات العمل
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="ملاحظات إضافية..."
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-bold"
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
                className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Inline Quick Add Modal (Inventory / Debt / Fault / Points) executed inside Clients page */}
      {inlineAction && (
        <div
          onClick={() => setInlineAction(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88svh] overflow-y-auto bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                {inlineAction.type === 'inventory'
                  ? `إضافة جرد — ${inlineAction.customerName}`
                  : inlineAction.type === 'note'
                  ? `ملاحظة — ${inlineAction.customerName}`
                  : inlineAction.type === 'debt'
                  ? `إضافة دين — ${inlineAction.customerName}`
                  : inlineAction.type === 'fault'
                  ? `إضافة عطل — ${inlineAction.customerName}`
                  : `إضافة نقاط — ${inlineAction.customerName}`}
              </h3>
              <button
                type="button"
                onClick={() => setInlineAction(null)}
                className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {inlineAction.type === 'debt' && (
              <form onSubmit={handleSaveInlineDebt} className="space-y-2.5">
                <div className="flex gap-1.5 bg-[#f4f8ff] dark:bg-[#0c0c0f] p-1 rounded-xl border border-blue-200 dark:border-[#26262b]">
                  <button
                    type="button"
                    onClick={() => setNewDebtDir('receivable')}
                    className={`flex-1 py-1.5 rounded-lg font-extrabold cursor-pointer ${
                      newDebtDir === 'receivable' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    لي (أطلب الزبون)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewDebtDir('payable')}
                    className={`flex-1 py-1.5 rounded-lg font-extrabold cursor-pointer ${
                      newDebtDir === 'payable' ? 'bg-rose-600 text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    عليّ
                  </button>
                </div>
                <div className="flex gap-1.5 bg-[#f4f8ff] dark:bg-[#0c0c0f] p-1 rounded-xl border border-blue-200 dark:border-[#26262b]">
                  <button
                    type="button"
                    onClick={() => setNewDebtBilling('lump_sum')}
                    className={`flex-1 py-1.5 rounded-lg font-extrabold cursor-pointer ${
                      newDebtBilling === 'lump_sum' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    بالمجمل
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewDebtBilling('points')}
                    className={`flex-1 py-1.5 rounded-lg font-extrabold cursor-pointer ${
                      newDebtBilling === 'points' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    بالنقاط
                  </button>
                </div>
                <input
                  type="text"
                  value={newDebtReason}
                  onChange={(e) => setNewDebtReason(e.target.value)}
                  placeholder="السبب / تفاصيل العمل..."
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-bold"
                />
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    value={newDebtTotal}
                    onChange={(e) => setNewDebtTotal(e.target.value)}
                    placeholder="المبلغ الكلي"
                    className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] font-mono-tech font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => appendThreeZeros(setNewDebtTotal, newDebtTotal)}
                    className="px-2.5 py-2 rounded-xl bg-blue-600/15 border border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300 font-mono-tech font-extrabold cursor-pointer"
                  >
                    000
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    value={newDebtPaid}
                    onChange={(e) => setNewDebtPaid(e.target.value)}
                    placeholder="الواصل"
                    className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] font-mono-tech font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => appendThreeZeros(setNewDebtPaid, newDebtPaid)}
                    className="px-2.5 py-2 rounded-xl bg-blue-600/15 border border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300 font-mono-tech font-extrabold cursor-pointer"
                  >
                    000
                  </button>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold cursor-pointer"
                >
                  حفظ الدين
                </button>
              </form>
            )}

            {inlineAction.type === 'inventory' && (
              <form onSubmit={handleSaveInlineInventory} className="space-y-2.5">
                <input
                  type="text"
                  value={newInvTitle}
                  onChange={(e) => setNewInvTitle(e.target.value)}
                  placeholder="اسم ملف الجرد..."
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] font-bold"
                />
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newInvMatName}
                    onChange={(e) => setNewInvMatName(e.target.value)}
                    placeholder="اسم المادة..."
                    className="flex-1 min-w-0 px-2.5 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] font-bold"
                  />
                  <input
                    type="number"
                    min={1}
                    value={newInvMatQty}
                    onChange={(e) => setNewInvMatQty(e.target.value)}
                    className="w-16 px-2 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] font-mono-tech font-bold text-center"
                  />
                  <div className="w-20 shrink-0">
                    <AppSelect
                      value={newInvMatUnit}
                      onChange={(val) => setNewInvMatUnit(val as InventoryUnit)}
                      options={[
                        { value: 'قطعة', label: 'قطعة' },
                        { value: 'لفة', label: 'لفة' },
                        { value: 'متر', label: 'متر' },
                        { value: 'رول', label: 'رول' },
                        { value: 'علبة', label: 'علبة' },
                      ]}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddInlineInvMat}
                    className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                {newInvLines.length > 0 && (
                  <div className="max-h-36 overflow-y-auto space-y-1">
                    {newInvLines.map((ln) => (
                      <div
                        key={ln.id}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/70 dark:border-[#26262b]"
                      >
                        <span className="font-bold truncate">
                          {ln.name} — {ln.finalQty} {ln.unit}
                        </span>
                        <button
                          type="button"
                          onClick={() => setNewInvLines((prev) => prev.filter((x) => x.id !== ln.id))}
                          className="text-red-500 p-0.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold cursor-pointer"
                >
                  حفظ الجرد بملف الزبون
                </button>
              </form>
            )}

            {inlineAction.type === 'note' && (
              <form onSubmit={handleSaveInlineNote} className="space-y-2.5">
                <input
                  type="text"
                  value={newNoteTitle}
                  onChange={(e) => setNewNoteTitle(e.target.value)}
                  placeholder="عنوان الملاحظة (اختياري)..."
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] font-bold"
                />
                <textarea
                  rows={4}
                  required
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="اكتب الملاحظة الخاصة بهذا الزبون..."
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] font-bold"
                />
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                    الأهمية:
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(['blue', 'green', 'yellow', 'red'] as NoteColorId[]).map((cid) => {
                      const meta = NOTE_COLOR_META[cid];
                      const active = newNoteColor === cid;
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => setNewNoteColor(cid)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                            active
                              ? `${meta.cardTint} ${meta.borderTint} ring-1 ring-blue-500 text-slate-900 dark:text-white`
                              : 'bg-white dark:bg-[#0c0c0f] border-blue-200/70 dark:border-[#26262b] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span className={`w-2.5 h-2.5 rounded-full ${meta.dotBg}`} />
                          <span>{meta.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold cursor-pointer"
                >
                  حفظ الملاحظة بملف الزبون
                </button>
              </form>
            )}

            {inlineAction.type === 'fault' && (
              <form onSubmit={handleSaveInlineFault} className="space-y-2.5">
                <input
                  type="text"
                  required
                  value={newFaultName}
                  onChange={(e) => setNewFaultName(e.target.value)}
                  placeholder="عنوان العطل..."
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] font-bold"
                />
                <div className="grid grid-cols-2 gap-2">
                  <AppSelect
                    value={newFaultCategory}
                    onChange={(val) => setNewFaultCategory(val as FaultCategoryId)}
                    options={FAULT_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))}
                  />
                  <AppSelect
                    value={newFaultSeverity}
                    onChange={(val) => setNewFaultSeverity(val as FaultSeverity)}
                    options={[
                      { value: 'low', label: 'بسيط' },
                      { value: 'medium', label: 'متوسط' },
                      { value: 'high', label: 'خطر' },
                    ]}
                  />
                </div>
                <textarea
                  rows={2}
                  value={newFaultSymptoms}
                  onChange={(e) => setNewFaultSymptoms(e.target.value)}
                  placeholder="وصف الأعراض والموقع..."
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] font-bold"
                />
                <input
                  type="text"
                  value={newFaultTreatment}
                  onChange={(e) => setNewFaultTreatment(e.target.value)}
                  placeholder="العلاج أو الإجراء المقترح..."
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] font-bold"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-extrabold cursor-pointer"
                >
                  تسجيل العطل
                </button>
              </form>
            )}

            {inlineAction.type === 'points' && (
              <form onSubmit={handleSaveInlinePoints} className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-bold shrink-0">سعر النقطة:</label>
                  <input
                    type="number"
                    min={0}
                    step={250}
                    value={newPointsPrice}
                    onChange={(e) => setNewPointsPrice(e.target.value)}
                    className="w-28 px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] font-mono-tech font-bold"
                  />
                  <input
                    type="text"
                    value={newPointsSearch}
                    onChange={(e) => setNewPointsSearch(e.target.value)}
                    placeholder="ابحث بند..."
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] font-bold"
                  />
                </div>
                <div className="max-h-36 overflow-y-auto grid grid-cols-1 gap-1">
                  {DEFAULT_POINTS_CATALOG.filter((it) =>
                    newPointsSearch.trim()
                      ? it.nameAr.includes(newPointsSearch.trim())
                      : true
                  )
                    .slice(0, 18)
                    .map((it) => {
                      const ptsVal = it.basePoints ?? 1;
                      return (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() => {
                            setNewPointsDraft((prev) => {
                              const found = prev.find((x) => x.catalogId === it.id);
                              if (found) {
                                return prev.map((x) =>
                                  x.catalogId === it.id ? { ...x, qty: x.qty + 1 } : x
                                );
                              }
                              return [
                                { catalogId: it.id, nameAr: it.nameAr, pointsPerUnit: ptsVal, qty: 1 },
                                ...prev,
                              ];
                            });
                          }}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/70 dark:border-[#26262b] hover:border-blue-500 text-right cursor-pointer"
                        >
                          <span className="truncate font-bold">{it.nameAr}</span>
                          <span className="font-mono-tech text-[11px] font-extrabold text-blue-600 dark:text-blue-400 shrink-0">
                            +{ptsVal} نقطة
                          </span>
                        </button>
                      );
                    })}
                </div>
                {newPointsDraft.length > 0 && (
                  <div className="max-h-32 overflow-y-auto space-y-1 border-t border-blue-200/70 dark:border-[#26262b] pt-2">
                    {newPointsDraft.map((d) => (
                      <div key={d.catalogId} className="flex items-center justify-between gap-2">
                        <span className="truncate font-bold">{d.nameAr}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setNewPointsDraft((prev) =>
                                prev
                                  .map((x) =>
                                    x.catalogId === d.catalogId ? { ...x, qty: x.qty - 1 } : x
                                  )
                                  .filter((x) => x.qty > 0)
                              )
                            }
                            className="w-6 h-6 rounded-md bg-slate-200 dark:bg-[#0c0c0f] flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono-tech font-extrabold min-w-[20px] text-center">
                            {d.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setNewPointsDraft((prev) =>
                                prev.map((x) =>
                                  x.catalogId === d.catalogId ? { ...x, qty: x.qty + 1 } : x
                                )
                              )
                            }
                            className="w-6 h-6 rounded-md bg-blue-600 text-white flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={newPointsDraft.length === 0}
                  className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-extrabold cursor-pointer"
                >
                  حفظ النقاط بملف الزبون
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Hidden Camera & Multi-Select Gallery Inputs for Client Photos */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handlePhotoFilePicked}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handlePhotoFilePicked}
        className="hidden"
      />

      {/* Fast Multi-Shot In-App Camera Modal */}
      {cameraModalTarget && (
        <MultiShotCameraModal
          customerName={cameraModalTarget.customerName}
          onSavePhotos={(files) => {
            const target = cameraModalTarget;
            setCameraModalTarget(null);
            void saveMultipleClientPhotos(target, files);
          }}
          onFallbackNativeCamera={() => triggerNativeCameraFallback(cameraModalTarget)}
          onClose={() => setCameraModalTarget(null)}
        />
      )}

      {/* Fullscreen Photo Zoom Viewer */}
      {zoomedPhoto && (
        <div
          onClick={() => setZoomedPhoto(null)}
          className="fixed inset-0 z-[110] bg-slate-950/95 flex flex-col"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 text-white"
          >
            <div className="min-w-0">
              <div className="text-sm font-extrabold truncate">{zoomedPhoto.record.label}</div>
              <div className="text-[11px] text-slate-300 font-mono-tech">
                {zoomedPhoto.record.width}×{zoomedPhoto.record.height} ·{' '}
                {formatPhotoSize(zoomedPhoto.record.sizeBytes)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setZoomedPhoto(null)}
              aria-label="إغلاق المعاينة"
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            onClick={(e) => {
              e.stopPropagation();
              setZoomedPhoto((prev) => (prev ? { ...prev, zoomed: !prev.zoomed } : null));
            }}
            className={`flex-1 min-h-0 flex items-center justify-center p-3 ${
              zoomedPhoto.zoomed ? 'overflow-auto' : 'overflow-hidden'
            }`}
          >
            <img
              src={zoomedPhoto.url}
              alt={zoomedPhoto.record.label}
              className={`rounded-xl select-none transition-transform duration-200 cursor-zoom-in ${
                zoomedPhoto.zoomed
                  ? 'max-w-none w-[190%] sm:w-[150%] cursor-zoom-out'
                  : 'max-w-full max-h-full object-contain'
              }`}
            />
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="shrink-0 flex items-center justify-center gap-3 px-4 py-3 border-t border-white/10"
          >
            <button
              type="button"
              onClick={() =>
                setZoomedPhoto((prev) => (prev ? { ...prev, zoomed: !prev.zoomed } : null))
              }
              aria-label={zoomedPhoto.zoomed ? 'تصغير' : 'تكبير'}
              title={zoomedPhoto.zoomed ? 'تصغير' : 'تكبير'}
              className="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              {zoomedPhoto.zoomed ? (
                <ZoomOut className="w-5 h-5" />
              ) : (
                <ZoomIn className="w-5 h-5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleSharePhoto(zoomedPhoto.record, zoomedPhoto.url)}
              aria-label="مشاركة الصورة"
              title="مشاركة"
              className="w-11 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center cursor-pointer"
            >
              <Share2 className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => handleDownloadPhoto(zoomedPhoto.record, zoomedPhoto.url)}
              aria-label="تحميل الصورة"
              title="تحميل"
              className="w-11 h-11 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center cursor-pointer"
            >
              <Download className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => void handleDeletePhotoToTrash(zoomedPhoto.record)}
              aria-label="حذف للسلة"
              title="حذف للسلة"
              className="w-11 h-11 rounded-xl bg-red-600 hover:bg-red-500 text-white flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-2xl bg-slate-900 dark:bg-[#121215] border border-emerald-500/60 text-white text-xs font-extrabold shadow-2xl">
          {toastMsg}
        </div>
      )}
    </div>
  );
};
