import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  History,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  ALL_UNITS,
  generateImportSuggestionsFromWorkspace,
  INVENTORY_CATEGORIES,
  INVENTORY_CATEGORY_MAP,
  SEED_INVENTORY_ITEMS,
} from '../data/inventoryCatalog';
import type {
  InventoryCategoryId,
  InventoryItem,
  InventoryLogEntry,
  InventoryProjectLine,
  InventoryProjectList,
  InventoryUnit,
  SuggestedImportMaterial,
} from '../types/inventory';
import {
  exportInventoryListToCsv,
  exportInventoryListToPdf,
  type InventoryExportRow,
} from '../utils/exportHelpers';
import type { SavedProjectMeta } from '../utils/projectStore';

const INVENTORY_ITEMS_KEY = 'electrician_inventory_items_v1';
const INVENTORY_PROJECTS_KEY = 'electrician_inventory_projects_v1';
const INVENTORY_LOGS_KEY = 'electrician_inventory_logs_v1';

interface InventoryWorkspaceProps {
  savedProjects: SavedProjectMeta[];
}

type InventoryTab = 'stock' | 'shopping' | 'projects' | 'logs';

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 320;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => reject(new Error('invalid image'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('read failed'));
    reader.readAsDataURL(file);
  });
}

function formatMoneyIQD(n: number | undefined): string {
  if (!n || !Number.isFinite(n)) return '—';
  return `${Math.round(n).toLocaleString('en-US')} د.ع`;
}

function computeWasteApplied(
  category: InventoryCategoryId,
  baseQty: number,
  wastePercent: number
): { finalQty: number; appliedPercent: number } {
  const supportsWaste = Boolean(INVENTORY_CATEGORY_MAP[category]?.supportsWaste);
  if (!supportsWaste || wastePercent <= 0) {
    return { finalQty: baseQty, appliedPercent: 0 };
  }
  return {
    finalQty: Math.ceil(baseQty * (1 + wastePercent / 100)),
    appliedPercent: wastePercent,
  };
}

function buildItemSpecs(item: {
  subType?: string;
  sizeOrGauge?: string;
  polarity?: string;
  color?: string;
  brand?: string;
  model?: string;
}): string {
  return [
    item.subType,
    item.sizeOrGauge,
    item.polarity,
    item.color,
    item.brand,
    item.model,
  ]
    .filter(Boolean)
    .join(' · ');
}

export const InventoryWorkspace: React.FC<InventoryWorkspaceProps> = ({
  savedProjects,
}) => {
  const [activeTab, setActiveTab] = useState<InventoryTab>('stock');

  const [items, setItems] = useState<InventoryItem[]>(() => {
    try {
      const raw = localStorage.getItem(INVENTORY_ITEMS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as InventoryItem[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return SEED_INVENTORY_ITEMS;
  });

  const [projectLists, setProjectLists] = useState<InventoryProjectList[]>(() => {
    try {
      const raw = localStorage.getItem(INVENTORY_PROJECTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as InventoryProjectList[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [
      {
        id: 'proj_inv_default',
        projectName: 'مشروع العمل الحالي',
        wastePercent: 10,
        lines: [],
        updatedAt: new Date().toISOString(),
      },
    ];
  });

  const [logs, setLogs] = useState<InventoryLogEntry[]>(() => {
    try {
      const raw = localStorage.getItem(INVENTORY_LOGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as InventoryLogEntry[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [selectedProjectListId, setSelectedProjectListId] = useState<string>(
    () => projectLists[0]?.id ?? 'proj_inv_default'
  );

  // Auto-save locally offline
  useEffect(() => {
    try {
      localStorage.setItem(INVENTORY_ITEMS_KEY, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, [items]);

  useEffect(() => {
    try {
      localStorage.setItem(INVENTORY_PROJECTS_KEY, JSON.stringify(projectLists));
    } catch {
      // ignore
    }
  }, [projectLists]);

  useEffect(() => {
    try {
      localStorage.setItem(INVENTORY_LOGS_KEY, JSON.stringify(logs.slice(0, 300)));
    } catch {
      // ignore
    }
  }, [logs]);

  // Stock Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | InventoryCategoryId>('all');
  const [filterSize, setFilterSize] = useState<string>('all');
  const [filterColor, setFilterColor] = useState<string>('all');
  const [filterBrand, setFilterBrand] = useState<string>('all');
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  // Toast feedback
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 2800);
  };

  // Add / Edit Item Modal
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [formCategory, setFormCategory] = useState<InventoryCategoryId>('wires');
  const [formName, setFormName] = useState('');
  const [formSubType, setFormSubType] = useState('');
  const [formSize, setFormSize] = useState('');
  const [formPolarity, setFormPolarity] = useState('');
  const [formColor, setFormColor] = useState('');
  const [formBrand, setFormBrand] = useState('');
  const [formModel, setFormModel] = useState('');
  const [formUnit, setFormUnit] = useState<InventoryUnit>('رول');
  const [formMetersPerUnit, setFormMetersPerUnit] = useState<string>('100');
  const [formStockQty, setFormStockQty] = useState<string>('1');
  const [formMinThreshold, setFormMinThreshold] = useState<string>('2');
  const [formRequiredQty, setFormRequiredQty] = useState<string>('2');
  const [formBuyPrice, setFormBuyPrice] = useState<string>('');
  const [formSellPrice, setFormSellPrice] = useState<string>('');
  const [formSupplier, setFormSupplier] = useState<string>('');
  const [formLastPurchaseDate, setFormLastPurchaseDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [formNotes, setFormNotes] = useState<string>('');
  const [formImageDataUrl, setFormImageDataUrl] = useState<string | undefined>(undefined);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Project Material Management State
  const [showNewProjectPrompt, setShowNewProjectPrompt] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [linkedSavedProjId, setLinkedSavedProjId] = useState('');
  const [showAddLineModal, setShowAddLineModal] = useState(false);
  const [selectedStockItemIdForProject, setSelectedStockItemIdForProject] = useState('');
  const [projectLineQty, setProjectLineQty] = useState('1');

  // Auto-import confirmation modal
  const [importSuggestions, setImportSuggestions] = useState<SuggestedImportMaterial[] | null>(null);

  // Distinct filter options derived from saved items
  const filterOptions = useMemo(() => {
    const sizes = new Set<string>();
    const colors = new Set<string>();
    const brands = new Set<string>();
    items.forEach((it) => {
      if (it.sizeOrGauge) sizes.add(it.sizeOrGauge);
      if (it.color) colors.add(it.color);
      if (it.brand) brands.add(it.brand);
    });
    return {
      sizes: Array.from(sizes),
      colors: Array.from(colors),
      brands: Array.from(brands),
    };
  }, [items]);

  const lowStockItems = useMemo(
    () => items.filter((it) => !it.isTool && it.stockQty <= it.minThreshold),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((it) => {
      if (filterCategory !== 'all' && it.category !== filterCategory) return false;
      if (filterSize !== 'all' && it.sizeOrGauge !== filterSize) return false;
      if (filterColor !== 'all' && it.color !== filterColor) return false;
      if (filterBrand !== 'all' && it.brand !== filterBrand) return false;
      if (onlyLowStock && (it.isTool || it.stockQty > it.minThreshold)) return false;
      if (!q) return true;
      const blob = `${it.name} ${it.subType || ''} ${it.sizeOrGauge || ''} ${it.color || ''} ${
        it.brand || ''
      } ${it.model || ''} ${it.supplier || ''} ${it.notes || ''}`.toLowerCase();
      return blob.includes(q);
    });
  }, [items, filterCategory, filterSize, filterColor, filterBrand, onlyLowStock, searchQuery]);

  const appendLog = (entry: Omit<InventoryLogEntry, 'id' | 'timestamp'>) => {
    setLogs((prev) => [
      {
        ...entry,
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleAdjustStock = (item: InventoryItem, delta: number) => {
    const nextQty = Math.max(0, Number((item.stockQty + delta).toFixed(2)));
    const actualDelta = Number((nextQty - item.stockQty).toFixed(2));
    if (actualDelta === 0) return;

    setItems((prev) =>
      prev.map((x) =>
        x.id === item.id
          ? { ...x, stockQty: nextQty, updatedAt: new Date().toISOString() }
          : x
      )
    );
    appendLog({
      itemId: item.id,
      itemName: item.name,
      category: item.category,
      unit: item.unit,
      type: actualDelta > 0 ? 'in' : 'out',
      delta: actualDelta,
      stockAfter: nextQty,
      note: actualDelta > 0 ? 'إضافة سريعة للمخزن' : 'سحب يدوي من المخزن',
    });
  };

  const openQuickAddModal = (presetCategory?: InventoryCategoryId) => {
    const cat = presetCategory ?? (filterCategory !== 'all' ? filterCategory : 'wires');
    const cfg = INVENTORY_CATEGORY_MAP[cat];
    setEditingItemId(null);
    setFormCategory(cat);
    setFormName('');
    setFormSubType(cfg.fields.subType?.options[0] ?? '');
    setFormSize(cfg.fields.sizeOrGauge?.options[0] ?? '');
    setFormPolarity(cfg.fields.polarity?.options[0] ?? '');
    setFormColor(cfg.fields.color?.options[0] ?? '');
    setFormBrand('');
    setFormModel('');
    setFormUnit(cfg.defaultUnit);
    setFormMetersPerUnit(cat === 'wires' ? '100' : cat === 'pipes' ? '50' : '');
    setFormStockQty('1');
    setFormMinThreshold(cat === 'tools' ? '1' : '2');
    setFormRequiredQty(cat === 'tools' ? '1' : '2');
    setFormBuyPrice('');
    setFormSellPrice('');
    setFormSupplier('');
    setFormLastPurchaseDate(new Date().toISOString().slice(0, 10));
    setFormNotes('');
    setFormImageDataUrl(undefined);
    setShowItemModal(true);
  };

  const openEditModal = (it: InventoryItem) => {
    setEditingItemId(it.id);
    setFormCategory(it.category);
    setFormName(it.name);
    setFormSubType(it.subType ?? '');
    setFormSize(it.sizeOrGauge ?? '');
    setFormPolarity(it.polarity ?? '');
    setFormColor(it.color ?? '');
    setFormBrand(it.brand ?? '');
    setFormModel(it.model ?? '');
    setFormUnit(it.unit);
    setFormMetersPerUnit(it.metersPerUnit ? String(it.metersPerUnit) : '');
    setFormStockQty(String(it.stockQty));
    setFormMinThreshold(String(it.minThreshold));
    setFormRequiredQty(String(it.requiredQty));
    setFormBuyPrice(it.buyPrice ? String(it.buyPrice) : '');
    setFormSellPrice(it.sellPrice ? String(it.sellPrice) : '');
    setFormSupplier(it.supplier ?? '');
    setFormLastPurchaseDate(it.lastPurchaseDate ?? new Date().toISOString().slice(0, 10));
    setFormNotes(it.notes ?? '');
    setFormImageDataUrl(it.imageDataUrl);
    setShowItemModal(true);
  };

  const handleSelectFormCategory = (cat: InventoryCategoryId) => {
    const cfg = INVENTORY_CATEGORY_MAP[cat];
    setFormCategory(cat);
    if (!editingItemId) {
      setFormUnit(cfg.defaultUnit);
      setFormSubType(cfg.fields.subType?.options[0] ?? '');
      setFormSize(cfg.fields.sizeOrGauge?.options[0] ?? '');
      setFormPolarity(cfg.fields.polarity?.options[0] ?? '');
      setFormColor(cfg.fields.color?.options[0] ?? '');
      setFormMetersPerUnit(cat === 'wires' ? '100' : cat === 'pipes' ? '50' : '');
    }
  };

  const handleSaveItemForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cfg = INVENTORY_CATEGORY_MAP[formCategory];
    const autoNameParts = [
      formSubType || cfg.labelAr,
      formSize,
      formPolarity,
      formColor,
      formBrand,
    ].filter(Boolean);
    const finalName = formName.trim() || autoNameParts.join(' ');
    const stockVal = Math.max(0, Number(formStockQty) || 0);
    const minVal = Math.max(0, Number(formMinThreshold) || 0);
    const reqVal = Math.max(0, Number(formRequiredQty) || 0);
    const nowIso = new Date().toISOString();

    const record: InventoryItem = {
      id: editingItemId ?? `inv_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: finalName,
      category: formCategory,
      subType: formSubType.trim() || undefined,
      sizeOrGauge: formSize.trim() || undefined,
      polarity: formPolarity.trim() || undefined,
      color: formColor.trim() || undefined,
      brand: formBrand.trim() || undefined,
      model: formModel.trim() || undefined,
      unit: formUnit,
      metersPerUnit: formMetersPerUnit ? Math.max(1, Number(formMetersPerUnit)) : undefined,
      stockQty: stockVal,
      minThreshold: minVal,
      requiredQty: reqVal,
      buyPrice: formBuyPrice ? Math.max(0, Number(formBuyPrice)) : undefined,
      sellPrice: formSellPrice ? Math.max(0, Number(formSellPrice)) : undefined,
      supplier: formSupplier.trim() || undefined,
      lastPurchaseDate: formLastPurchaseDate || undefined,
      notes: formNotes.trim() || undefined,
      imageDataUrl: formImageDataUrl,
      isTool: Boolean(cfg.isToolCategory),
      updatedAt: nowIso,
    };

    if (editingItemId) {
      const prevItem = items.find((x) => x.id === editingItemId);
      setItems((prev) => prev.map((x) => (x.id === editingItemId ? record : x)));
      if (prevItem && prevItem.stockQty !== stockVal) {
        appendLog({
          itemId: record.id,
          itemName: record.name,
          category: record.category,
          unit: record.unit,
          type: 'adjust',
          delta: Number((stockVal - prevItem.stockQty).toFixed(2)),
          stockAfter: stockVal,
          note: 'تعديل بيانات المادة والكمية',
        });
      }
      showToast('تم تحديث بيانات المادة');
    } else {
      setItems((prev) => [record, ...prev]);
      appendLog({
        itemId: record.id,
        itemName: record.name,
        category: record.category,
        unit: record.unit,
        type: 'in',
        delta: stockVal,
        stockAfter: stockVal,
        note: record.isTool ? 'تسجيل عدة / أداة جديدة' : 'إضافة مادة جديدة للمخزن',
        projectOrSupplier: record.supplier,
      });
      showToast('تمت إضافة المادة وحفظها محلياً');
    }
    setShowItemModal(false);
  };

  const handleDeleteItem = (it: InventoryItem) => {
    setItems((prev) => prev.filter((x) => x.id !== it.id));
    showToast(`تم حذف ${it.name}`);
  };

  // Shopping list: auto-calculated shortage sorted & grouped by supplier
  interface ShoppingEntry {
    item: InventoryItem;
    toBuyQty: number;
    estimatedCost: number;
    supplierGroup: string;
    reasonText: string;
  }

  const activeProject = useMemo(
    () => projectLists.find((p) => p.id === selectedProjectListId) ?? projectLists[0],
    [projectLists, selectedProjectListId]
  );

  const shoppingListData = useMemo(() => {
    const entries: ShoppingEntry[] = [];
    for (const it of items) {
      if (it.isTool) continue;
      const warehouseNeed = Math.max(0, it.requiredQty - it.stockQty);
      const belowMinBuffer =
        it.stockQty <= it.minThreshold && warehouseNeed === 0
          ? Math.max(1, it.minThreshold - it.stockQty + 1)
          : 0;
      const toBuyQty = warehouseNeed > 0 ? warehouseNeed : belowMinBuffer;
      if (toBuyQty <= 0) continue;

      entries.push({
        item: it,
        toBuyQty,
        estimatedCost: (it.buyPrice || 0) * toBuyQty,
        supplierGroup: it.supplier?.trim() || 'مورد عام / غير محدد',
        reasonText:
          warehouseNeed > 0
            ? `المطلوب ${it.requiredQty} - الموجود ${it.stockQty}`
            : `وصل للحد الأدنى (${it.minThreshold})`,
      });
    }

    const groups = new Map<string, ShoppingEntry[]>();
    entries
      .sort((a, b) => a.supplierGroup.localeCompare(b.supplierGroup, 'ar'))
      .forEach((entry) => {
        const list = groups.get(entry.supplierGroup) ?? [];
        list.push(entry);
        groups.set(entry.supplierGroup, list);
      });

    const totalCost = entries.reduce((s, e) => s + e.estimatedCost, 0);
    return {
      entries,
      groups: Array.from(groups.entries()),
      totalCost,
    };
  }, [items]);

  const handleMarkPurchased = (entry: ShoppingEntry) => {
    const today = new Date().toISOString().slice(0, 10);
    const nextQty = entry.item.stockQty + entry.toBuyQty;
    setItems((prev) =>
      prev.map((x) =>
        x.id === entry.item.id
          ? {
              ...x,
              stockQty: nextQty,
              lastPurchaseDate: today,
              updatedAt: new Date().toISOString(),
            }
          : x
      )
    );
    appendLog({
      itemId: entry.item.id,
      itemName: entry.item.name,
      category: entry.item.category,
      unit: entry.item.unit,
      type: 'purchase',
      delta: entry.toBuyQty,
      stockAfter: nextQty,
      note: 'تم الشراء من السوق وإضافته للمخزن',
      projectOrSupplier: entry.item.supplier,
    });
    showToast(`تمت إضافة ${entry.toBuyQty} ${entry.item.unit} من ${entry.item.name}`);
  };

  // Shopping List Export Builders
  const shoppingExportRows: InventoryExportRow[] = useMemo(
    () =>
      shoppingListData.entries.map((e) => ({
        name: e.item.name,
        categoryLabel: INVENTORY_CATEGORY_MAP[e.item.category].labelAr,
        spec: buildItemSpecs(e.item),
        qty: e.toBuyQty,
        unit: e.item.unit,
        supplierOrNote: e.supplierGroup,
        priceText: e.estimatedCost > 0 ? formatMoneyIQD(e.estimatedCost) : '—',
      })),
    [shoppingListData]
  );

  const shoppingWhatsAppText = useMemo(() => {
    if (shoppingListData.entries.length === 0) return 'لا توجد نواقص مطلوبة حالياً.';
    const lines: string[] = ['📋 *قائمة المواد المطلوبة للسوق (ورشة الكهربائي)*', ''];
    shoppingListData.groups.forEach(([supplier, groupItems]) => {
      lines.push(`🏪 *المورد: ${supplier}*`);
      groupItems.forEach((e, idx) => {
        const specs = [e.item.sizeOrGauge, e.item.color, e.item.brand].filter(Boolean).join(' - ');
        lines.push(
          `${idx + 1}. ${e.item.name}${specs ? ` (${specs})` : ''} — *${e.toBuyQty} ${e.item.unit}*`
        );
      });
      lines.push('');
    });
    if (shoppingListData.totalCost > 0) {
      lines.push(`💰 التكلفة التقديرية: ${formatMoneyIQD(shoppingListData.totalCost)}`);
    }
    return lines.join('\n');
  }, [shoppingListData]);

  // Project Material Calculations & Handlers
  const updateActiveProject = (updater: (proj: InventoryProjectList) => InventoryProjectList) => {
    if (!activeProject) return;
    setProjectLists((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? { ...updater(p), updatedAt: new Date().toISOString() }
          : p
      )
    );
  };

  const handleChangeProjectWaste = (nextWaste: number) => {
    const cleanWaste = Math.max(0, Math.min(50, nextWaste));
    updateActiveProject((proj) => ({
      ...proj,
      wastePercent: cleanWaste,
      lines: proj.lines.map((line) => {
        const { finalQty, appliedPercent } = computeWasteApplied(
          line.category,
          line.baseQty,
          cleanWaste
        );
        return {
          ...line,
          wastePercentApplied: appliedPercent,
          finalQty,
        };
      }),
    }));
  };

  const handleCreateProjectList = (e: React.FormEvent) => {
    e.preventDefault();
    const linked = savedProjects.find((p) => p.id === linkedSavedProjId);
    const title = newProjName.trim() || linked?.nameAr || `مشروع جديد ${projectLists.length + 1}`;
    const created: InventoryProjectList = {
      id: `proj_inv_${Date.now()}`,
      projectName: title,
      linkedProjectId: linked?.id,
      customerName: linked?.customerName,
      wastePercent: 10,
      lines: [],
      updatedAt: new Date().toISOString(),
    };
    setProjectLists((prev) => [created, ...prev]);
    setSelectedProjectListId(created.id);
    setNewProjName('');
    setLinkedSavedProjId('');
    setShowNewProjectPrompt(false);
    showToast(`تم إنشاء قائمة مواد لمشروع "${title}"`);
  };

  const handleAddStockItemToProject = (e: React.FormEvent) => {
    e.preventDefault();
    const stockItem = items.find((x) => x.id === selectedStockItemIdForProject);
    if (!stockItem || !activeProject) return;
    const baseQty = Math.max(1, Number(projectLineQty) || 1);
    const { finalQty, appliedPercent } = computeWasteApplied(
      stockItem.category,
      baseQty,
      activeProject.wastePercent
    );

    const newLine: InventoryProjectLine = {
      id: `pline_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      itemId: stockItem.id,
      name: stockItem.name,
      category: stockItem.category,
      unit: stockItem.unit,
      sizeOrGauge: stockItem.sizeOrGauge,
      color: stockItem.color,
      brand: stockItem.brand,
      supplier: stockItem.supplier,
      baseQty,
      wastePercentApplied: appliedPercent,
      finalQty,
      disbursedQty: 0,
      buyPrice: stockItem.buyPrice,
      sellPrice: stockItem.sellPrice,
      source: 'manual',
    };

    updateActiveProject((proj) => ({ ...proj, lines: [newLine, ...proj.lines] }));
    setShowAddLineModal(false);
    setProjectLineQty('1');
    showToast(`تمت إضافة ${stockItem.name} لقائمة المشروع`);
  };

  const handleDisburseLine = (line: InventoryProjectLine) => {
    if (!activeProject) return;
    const remainingToDisburse = Math.max(0, line.finalQty - line.disbursedQty);
    if (remainingToDisburse <= 0) {
      showToast('تم صرف كامل الكمية لهذا البند مسبقاً');
      return;
    }

    const stockItem = line.itemId
      ? items.find((x) => x.id === line.itemId)
      : items.find((x) => x.name === line.name && x.category === line.category);

    if (!stockItem) {
      showToast('المادة غير مرتبطة بصنف في المخزن — أضفها للمخزن أولاً');
      return;
    }

    const deductQty = Math.min(stockItem.stockQty, remainingToDisburse);
    if (deductQty <= 0) {
      showToast(`المخزن فارغ من "${stockItem.name}" — اشتريه من قائمة السوق أولاً`);
      return;
    }

    const nextStock = Number((stockItem.stockQty - deductQty).toFixed(2));
    setItems((prev) =>
      prev.map((x) =>
        x.id === stockItem.id
          ? { ...x, stockQty: nextStock, updatedAt: new Date().toISOString() }
          : x
      )
    );
    updateActiveProject((proj) => ({
      ...proj,
      lines: proj.lines.map((l) =>
        l.id === line.id ? { ...l, disbursedQty: l.disbursedQty + deductQty } : l
      ),
    }));
    appendLog({
      itemId: stockItem.id,
      itemName: stockItem.name,
      category: stockItem.category,
      unit: stockItem.unit,
      type: 'project_disburse',
      delta: -deductQty,
      stockAfter: nextStock,
      note: `صرف لمشروع (${activeProject.projectName})`,
      projectOrSupplier: activeProject.projectName,
    });
    showToast(`تم صرف ${deductQty} ${line.unit} من المخزن للمشروع`);
  };

  const handleOpenImportModal = () => {
    const suggestions = generateImportSuggestionsFromWorkspace(items);
    if (suggestions.length === 0) {
      showToast('لا توجد بنود في حاسبة النقاط أو مخطط السقف حالياً');
      return;
    }
    setImportSuggestions(suggestions);
  };

  const handleConfirmImportSuggestions = () => {
    if (!importSuggestions || !activeProject) return;
    const chosen = importSuggestions.filter((s) => s.selected && s.qty > 0);
    if (chosen.length === 0) {
      setImportSuggestions(null);
      return;
    }

    const newLines: InventoryProjectLine[] = chosen.map((s) => {
      const matched = s.matchedItemId ? items.find((it) => it.id === s.matchedItemId) : undefined;
      const { finalQty, appliedPercent } = computeWasteApplied(
        s.category,
        s.qty,
        activeProject.wastePercent
      );
      return {
        id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        itemId: matched?.id,
        name: matched?.name ?? s.name,
        category: s.category,
        unit: matched?.unit ?? s.unit,
        sizeOrGauge: matched?.sizeOrGauge ?? s.sizeOrGauge,
        color: matched?.color,
        brand: matched?.brand,
        supplier: matched?.supplier,
        baseQty: s.qty,
        wastePercentApplied: appliedPercent,
        finalQty,
        disbursedQty: 0,
        buyPrice: matched?.buyPrice,
        sellPrice: matched?.sellPrice,
        source: s.source,
      };
    });

    updateActiveProject((proj) => ({
      ...proj,
      lines: [...newLines, ...proj.lines],
    }));
    setImportSuggestions(null);
    showToast(`تم استيراد ${newLines.length} بنداً لقائمة مواد المشروع`);
  };

  const projectSummary = useMemo(() => {
    if (!activeProject) return { buyTotal: 0, sellTotal: 0, totalItems: 0 };
    let buyTotal = 0;
    let sellTotal = 0;
    for (const line of activeProject.lines) {
      buyTotal += (line.buyPrice || 0) * line.finalQty;
      sellTotal += (line.sellPrice || line.buyPrice || 0) * line.finalQty;
    }
    return {
      buyTotal,
      sellTotal,
      totalItems: activeProject.lines.length,
    };
  }, [activeProject]);

  const projectExportRows: InventoryExportRow[] = useMemo(() => {
    if (!activeProject) return [];
    return activeProject.lines.map((line) => ({
      name: line.name,
      categoryLabel: INVENTORY_CATEGORY_MAP[line.category].labelAr,
      spec: [
        line.sizeOrGauge,
        line.color,
        line.wastePercentApplied > 0 ? `+هدر ${line.wastePercentApplied}%` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      qty: line.finalQty,
      unit: line.unit,
      supplierOrNote:
        line.disbursedQty >= line.finalQty
          ? 'مصروف بالكامل'
          : `مصروف ${line.disbursedQty} من ${line.finalQty}`,
      priceText:
        line.buyPrice && line.buyPrice > 0
          ? formatMoneyIQD(line.buyPrice * line.finalQty)
          : '—',
    }));
  }, [activeProject]);

  const projectWhatsAppText = useMemo(() => {
    if (!activeProject || activeProject.lines.length === 0) {
      return 'قائمة مواد المشروع فارغة.';
    }
    const lines = [
      `📦 *قائمة مواد مشروع: ${activeProject.projectName}*`,
      `نسبة الهدر للأسلاك والأنابيب: ${activeProject.wastePercent}%`,
      '',
    ];
    activeProject.lines.forEach((l, i) => {
      lines.push(
        `${i + 1}. ${l.name}${l.sizeOrGauge ? ` (${l.sizeOrGauge})` : ''} — *${l.finalQty} ${l.unit}*`
      );
    });
    if (projectSummary.buyTotal > 0) {
      lines.push('');
      lines.push(`💰 إجمالي تكلفة المواد: ${formatMoneyIQD(projectSummary.buyTotal)}`);
    }
    return lines.join('\n');
  }, [activeProject, projectSummary.buyTotal]);

  const activeCatConfig = INVENTORY_CATEGORY_MAP[formCategory];

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#181c22] text-slate-900 dark:text-slate-100">
      {/* Top Action & Navigation Bar */}
      <div className="bg-white/95 dark:bg-[#222831] border-b border-blue-200/80 dark:border-[#303947] px-3 sm:px-5 py-2.5 shrink-0">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          {/* 4 Simple Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                {
                  id: 'stock' as InventoryTab,
                  label: 'المخزن',
                  icon: <Package className="w-4 h-4" />,
                  count: items.length,
                },
                {
                  id: 'shopping' as InventoryTab,
                  label: 'المطلوب للسوق',
                  icon: <ShoppingCart className="w-4 h-4" />,
                  count: shoppingListData.entries.length,
                },
                {
                  id: 'projects' as InventoryTab,
                  label: 'مواد المشاريع',
                  icon: <FolderKanban className="w-4 h-4" />,
                  count: activeProject?.lines.length ?? 0,
                },
                {
                  id: 'logs' as InventoryTab,
                  label: 'سجل الحركة',
                  icon: <History className="w-4 h-4" />,
                  count: logs.length,
                },
              ]
            ).map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`min-h-[42px] px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-blue-600 border-blue-500 text-white shadow-xs'
                      : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200 hover:border-blue-400'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                  <span
                    className={`font-mono-tech text-[11px] font-extrabold ${
                      active ? 'text-blue-100' : 'text-blue-600 dark:text-blue-400'
                    }`}
                  >
                    ({t.count})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quick Add Button */}
          <button
            type="button"
            onClick={() => openQuickAddModal()}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مادة سريعة</span>
          </button>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-4">
        <div className="max-w-6xl mx-auto space-y-4">
          {toastMsg && (
            <div className="p-3 rounded-2xl bg-emerald-600 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-md">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{toastMsg}</span>
            </div>
          )}

          {/* ================= TAB 1: WAREHOUSE STOCK ================= */}
          {activeTab === 'stock' && (
            <>
              {/* Low Stock Warning Strip */}
              {lowStockItems.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/70 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>
                      يوجد <strong className="font-mono-tech">{lowStockItems.length}</strong>{' '}
                      {lowStockItems.length === 1 ? 'مادة وصلت' : 'مواد وصلت'} للحد الأدنى للتنبيه
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setOnlyLowStock((s) => !s)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer border ${
                        onlyLowStock
                          ? 'bg-amber-600 border-amber-500 text-white'
                          : 'bg-white dark:bg-[#222831] border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
                      }`}
                    >
                      {onlyLowStock ? 'إظهار الكل' : 'عرض النواقص فقط'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('shopping')}
                      className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      قائمة السوق
                    </button>
                  </div>
                </div>
              )}

              {/* Search + Multi-Filter Card */}
              <div className="bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-3.5 space-y-3 shadow-xs">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث بالاسم، المقطع، الشركة، المورد أو الموديل..."
                    className="w-full pr-9 pl-3 py-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Category Filter Strip */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  <button
                    type="button"
                    onClick={() => setFilterCategory('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer border ${
                      filterCategory === 'all'
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    كل الأصناف ({items.length})
                  </button>
                  {INVENTORY_CATEGORIES.map((cat) => {
                    const count = items.filter((it) => it.category === cat.id).length;
                    const active = filterCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setFilterCategory(cat.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border ${
                          active
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {cat.labelAr} ({count})
                      </button>
                    );
                  })}
                </div>

                {/* Size, Color, Brand Filters */}
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={filterSize}
                    onChange={(e) => setFilterSize(e.target.value)}
                    className="px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">كل المقاسات / المقاطع</option>
                    {filterOptions.sizes.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  <select
                    value={filterColor}
                    onChange={(e) => setFilterColor(e.target.value)}
                    className="px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">كل الألوان</option>
                    {filterOptions.colors.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  <select
                    value={filterBrand}
                    onChange={(e) => setFilterBrand(e.target.value)}
                    className="px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">كل الشركات</option>
                    {filterOptions.brands.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Warehouse Items List */}
              {filteredItems.length === 0 ? (
                <div className="bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-8 text-center space-y-3">
                  <Package className="w-10 h-10 text-blue-500 mx-auto opacity-80" />
                  <div className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
                    لا توجد مواد مطابقة للبحث
                  </div>
                  <button
                    type="button"
                    onClick={() => openQuickAddModal()}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    + أضف مادة جديدة الآن
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredItems.map((item) => {
                    const catCfg = INVENTORY_CATEGORY_MAP[item.category];
                    const isLow = !item.isTool && item.stockQty <= item.minThreshold;
                    const deficit = item.isTool ? 0 : Math.max(0, item.requiredQty - item.stockQty);
                    const specs = buildItemSpecs(item);

                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl border p-3.5 shadow-xs flex flex-col justify-between gap-3 transition-colors ${
                          isLow
                            ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-300 dark:border-rose-700/70'
                            : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#303947]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          {item.imageDataUrl ? (
                            <img
                              src={item.imageDataUrl}
                              alt={item.name}
                              className="w-14 h-14 rounded-xl object-cover border border-blue-200 dark:border-[#303947] shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] flex items-center justify-center shrink-0 text-blue-600 dark:text-blue-400">
                              {item.isTool ? (
                                <Wrench className="w-5 h-5" />
                              ) : (
                                <Package className="w-5 h-5" />
                              )}
                            </div>
                          )}

                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                                {item.name}
                              </h3>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  title="تعديل"
                                  className="p-2 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-[#2a3340] cursor-pointer"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteItem(item)}
                                  title="حذف"
                                  className="p-2 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                              {catCfg.labelAr}
                              {specs ? ` · ${specs}` : ''}
                              {item.metersPerUnit ? ` · ${item.metersPerUnit}م/${item.unit}` : ''}
                            </div>

                            {item.isTool ? (
                              <div className="text-xs font-bold text-indigo-700 dark:text-indigo-300 mt-1">
                                أداة / عدة ورشة غير مستهلكة
                              </div>
                            ) : (
                              <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                                {isLow ? (
                                  <span className="font-extrabold text-rose-700 dark:text-rose-300">
                                    ناقص عن الحد الأدنى ({item.minThreshold})
                                  </span>
                                ) : (
                                  <span>الحد الأدنى: {item.minThreshold}</span>
                                )}
                                {' · '}
                                <span>المطلوب: {item.requiredQty}</span>
                                {deficit > 0 && (
                                  <>
                                    {' · '}
                                    <span className="font-extrabold text-amber-700 dark:text-amber-300">
                                      ينقصك {deficit} {item.unit}
                                    </span>
                                  </>
                                )}
                              </div>
                            )}

                            {(item.supplier || item.buyPrice) && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                {item.supplier ? `المورد: ${item.supplier}` : ''}
                                {item.supplier && item.buyPrice ? ' · ' : ''}
                                {item.buyPrice ? `سعر الشراء: ${formatMoneyIQD(item.buyPrice)}` : ''}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Large Accessible + / - Quantity Bar */}
                        <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-blue-100 dark:border-[#303947]">
                          <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                            الموجود في المخزن:
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleAdjustStock(item, -1)}
                              aria-label="إنقاص الكمية"
                              className="w-11 h-11 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-95 text-white flex items-center justify-center cursor-pointer shadow-xs"
                            >
                              <Minus className="w-5 h-5" />
                            </button>
                            <div className="min-w-[82px] text-center px-2">
                              <div className="font-mono-tech text-lg font-extrabold text-slate-900 dark:text-white leading-none">
                                {item.stockQty}
                              </div>
                              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                                {item.unit}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAdjustStock(item, 1)}
                              aria-label="زيادة الكمية"
                              className="w-11 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white flex items-center justify-center cursor-pointer shadow-xs"
                            >
                              <Plus className="w-5 h-5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* ================= TAB 2: AUTO SHOPPING LIST BY SUPPLIER ================= */}
          {activeTab === 'shopping' && (
            <>
              <div className="bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <ShoppingCart className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    <span>قائمة المطلوب شراؤه قبل الذهاب للسوق</span>
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    تُحسب تلقائياً من الفرق (المطلوب - الموجود) + المواد تحت الحد الأدنى، ومرتبة حسب المورد
                    {shoppingListData.totalCost > 0
                      ? ` · التكلفة التقديرية: ${formatMoneyIQD(shoppingListData.totalCost)}`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={shoppingExportRows.length === 0}
                    onClick={() =>
                      exportInventoryListToPdf(
                        'قائمة المطلوب شراؤه للسوق',
                        'مرتبة حسب المورد — ورشة الكهربائي',
                        shoppingExportRows,
                        shoppingListData.totalCost > 0
                          ? `التكلفة التقديرية للشراء: ${formatMoneyIQD(shoppingListData.totalCost)}`
                          : undefined
                      )
                    }
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={shoppingExportRows.length === 0}
                    onClick={() => exportInventoryListToCsv('shopping_list', shoppingExportRows)}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    disabled={shoppingExportRows.length === 0}
                    onClick={() => {
                      navigator.clipboard?.writeText(shoppingWhatsAppText);
                      showToast('تم نسخ قائمة السوق جاهزة للواتساب');
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <ClipboardCopy className="w-4 h-4" />
                    <span>نسخ</span>
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(shoppingWhatsAppText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-green-600 hover:bg-green-500 text-white text-xs font-extrabold flex items-center gap-1.5"
                  >
                    <span>واتساب</span>
                  </a>
                </div>
              </div>

              {shoppingListData.groups.length === 0 ? (
                <div className="bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-8 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                  <div className="text-sm font-extrabold text-slate-800 dark:text-white">
                    ممتاز! المخزن مكتمل ولا توجد نواقص للشراء حالياً
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    عندما تزيد الكمية المطلوبة لأي مادة أو تنخفض الكمية الموجودة عن الحد الأدنى ستظهر هنا تلقائياً.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {shoppingListData.groups.map(([supplier, groupItems]) => {
                    const groupCost = groupItems.reduce((s, e) => s + e.estimatedCost, 0);
                    return (
                      <section
                        key={supplier}
                        className="bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-3.5 sm:p-4 space-y-2.5 shadow-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-blue-100 dark:border-[#303947]">
                          <div className="text-sm font-extrabold text-blue-700 dark:text-blue-300">
                            المورد: {supplier}
                          </div>
                          <div className="text-xs font-bold text-slate-600 dark:text-slate-400">
                            {groupItems.length} مادة
                            {groupCost > 0 ? ` · ${formatMoneyIQD(groupCost)}` : ''}
                          </div>
                        </div>

                        <div className="space-y-2">
                          {groupItems.map((entry) => {
                            const specs = buildItemSpecs(entry.item);
                            return (
                              <div
                                key={entry.item.id}
                                className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/70 dark:border-[#303947]"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                                    {entry.item.name}
                                  </div>
                                  <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                                    {specs ? `${specs} · ` : ''}
                                    {entry.reasonText}
                                    {entry.estimatedCost > 0
                                      ? ` · ${formatMoneyIQD(entry.estimatedCost)}`
                                      : ''}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <div className="text-left px-2">
                                    <span className="font-mono-tech text-base font-extrabold text-blue-700 dark:text-blue-300">
                                      {entry.toBuyQty}
                                    </span>{' '}
                                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                      {entry.item.unit}
                                    </span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => handleMarkPurchased(entry)}
                                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                                  >
                                    <Check className="w-4 h-4" />
                                    <span>تم الشراء</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* ================= TAB 3: PROJECT MATERIALS + WASTE + AUTO IMPORT ================= */}
          {activeTab === 'projects' && activeProject && (
            <>
              {/* Project Selector + Waste % + Auto-Import Toolbar */}
              <div className="bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                    <select
                      value={activeProject.id}
                      onChange={(e) => setSelectedProjectListId(e.target.value)}
                      className="flex-1 min-w-[180px] px-3 py-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white"
                    >
                      {projectLists.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.projectName}
                          {p.customerName ? ` (${p.customerName})` : ''}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setShowNewProjectPrompt(true)}
                      className="min-h-[42px] px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-extrabold text-blue-700 dark:text-blue-300 cursor-pointer whitespace-nowrap"
                    >
                      + مشروع جديد
                    </button>
                  </div>

                  {/* Adjustable Waste Percentage for Wires & Pipes */}
                  <div className="flex items-center gap-2 bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] px-3 py-2 rounded-xl">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      نسبة الهدر (للأسلاك والبوري):
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={activeProject.wastePercent}
                      onChange={(e) => handleChangeProjectWaste(Number(e.target.value) || 0)}
                      className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-center font-mono-tech text-sm font-extrabold text-blue-700 dark:text-blue-300"
                    />
                    <span className="font-mono-tech text-xs font-extrabold">%</span>
                  </div>
                </div>

                {/* Action Buttons: Auto-Import from Points/Ceiling, Add from Stock, Export */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-100 dark:border-[#303947]">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenImportModal}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>استيراد من النقاط ومخطط السقف</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStockItemIdForProject(items[0]?.id ?? '');
                        setProjectLineQty('1');
                        setShowAddLineModal(true);
                      }}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إضافة مادة للمشروع</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={projectExportRows.length === 0}
                      onClick={() =>
                        exportInventoryListToPdf(
                          `مواد مشروع: ${activeProject.projectName}`,
                          `نسبة الهدر: ${activeProject.wastePercent}%`,
                          projectExportRows,
                          projectSummary.buyTotal > 0
                            ? `إجمالي تكلفة الشراء: ${formatMoneyIQD(projectSummary.buyTotal)} | البيع: ${formatMoneyIQD(projectSummary.sellTotal)}`
                            : undefined
                        )
                      }
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                    >
                      <FileText className="w-4 h-4" />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      disabled={projectExportRows.length === 0}
                      onClick={() =>
                        exportInventoryListToCsv(
                          `project_${activeProject.projectName}`,
                          projectExportRows
                        )
                      }
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>CSV</span>
                    </button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(projectWhatsAppText)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-green-600 hover:bg-green-500 text-white text-xs font-extrabold flex items-center gap-1"
                    >
                      <span>واتساب</span>
                    </a>
                  </div>
                </div>

                {/* Project Cost Summary */}
                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947]">
                    <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      عدد المواد
                    </div>
                    <div className="font-mono-tech text-sm sm:text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {projectSummary.totalItems}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947]">
                    <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      تكلفة الشراء
                    </div>
                    <div className="font-mono-tech text-sm sm:text-base font-extrabold text-blue-700 dark:text-blue-300 mt-0.5">
                      {formatMoneyIQD(projectSummary.buyTotal)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947]">
                    <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      سعر البيع
                    </div>
                    <div className="font-mono-tech text-sm sm:text-base font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
                      {formatMoneyIQD(projectSummary.sellTotal)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Project Lines List */}
              {activeProject.lines.length === 0 ? (
                <div className="bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-8 text-center space-y-3">
                  <FolderKanban className="w-10 h-10 text-blue-500 mx-auto opacity-80" />
                  <div className="text-sm font-extrabold text-slate-800 dark:text-white">
                    لا توجد مواد مسجلة لهذا المشروع بعد
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    اضغط على «استيراد من النقاط ومخطط السقف» لحساب المواد تلقائياً أو أضف من المخزن يدوياً.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activeProject.lines.map((line) => {
                    const matchedStock = line.itemId
                      ? items.find((x) => x.id === line.itemId)
                      : items.find((x) => x.name === line.name && x.category === line.category);
                    const remainingToDisburse = Math.max(0, line.finalQty - line.disbursedQty);
                    const isDone = remainingToDisburse === 0;

                    return (
                      <div
                        key={line.id}
                        className="bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                              {line.name}
                            </h4>
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                            {INVENTORY_CATEGORY_MAP[line.category].labelAr}
                            {line.sizeOrGauge ? ` · ${line.sizeOrGauge}` : ''}
                            {line.wastePercentApplied > 0
                              ? ` · أساسي ${line.baseQty} + هدر ${line.wastePercentApplied}%`
                              : ''}
                            {matchedStock
                              ? ` · المتوفر بالمخزن: ${matchedStock.stockQty} ${matchedStock.unit}`
                              : ' · غير موجود بالمخزن'}
                          </div>
                          <div className="text-xs font-bold mt-1 text-slate-700 dark:text-slate-300">
                            المصروف للمشروع:{' '}
                            <span className="font-mono-tech text-blue-700 dark:text-blue-300">
                              {line.disbursedQty} / {line.finalQty} {line.unit}
                            </span>
                            {line.buyPrice
                              ? ` · ${formatMoneyIQD(line.buyPrice * line.finalQty)}`
                              : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isDone}
                            onClick={() => handleDisburseLine(line)}
                            className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                              isDone
                                ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 cursor-default'
                                : 'bg-blue-600 hover:bg-blue-500 text-white'
                            }`}
                          >
                            <ArrowUpFromLine className="w-4 h-4" />
                            <span>{isDone ? 'تم الصرف' : 'صرف للمشروع'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveProject((proj) => ({
                                ...proj,
                                lines: proj.lines.filter((l) => l.id !== line.id),
                              }))
                            }
                            className="p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] text-red-600 dark:text-red-400 cursor-pointer"
                            title="حذف من المشروع"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* ================= TAB 4: MOVEMENT AUDIT LOG ================= */}
          {activeTab === 'logs' && (
            <div className="bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <History className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  <span>سجل حركة المخزن (الدخول والخروج)</span>
                </h2>
                {logs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogs([]);
                      showToast('تم مسح سجل الحركة');
                    }}
                    className="text-xs font-bold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    مسح السجل
                  </button>
                )}
              </div>

              {logs.length === 0 ? (
                <div className="py-8 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  لا توجد حركات مسجلة بعد — أي زيادة أو نقصان أو شراء أو صرف لمشروع سيسجل هنا تلقائياً.
                </div>
              ) : (
                <div className="space-y-2">
                  {logs.map((log) => {
                    const isIn = log.delta >= 0;
                    const dt = new Date(log.timestamp);
                    const timeStr = Number.isNaN(dt.getTime())
                      ? ''
                      : `${dt.toLocaleDateString('ar-IQ')} · ${dt.toLocaleTimeString('ar-IQ', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}`;
                    return (
                      <div
                        key={log.id}
                        className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/70 dark:border-[#303947]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              isIn
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {isIn ? (
                              <ArrowDownToLine className="w-4 h-4" />
                            ) : (
                              <ArrowUpFromLine className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {log.itemName}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-400">
                              {log.note}
                              {log.projectOrSupplier ? ` · ${log.projectOrSupplier}` : ''}
                              {timeStr ? ` · ${timeStr}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="text-left shrink-0">
                          <div
                            className={`font-mono-tech text-sm font-extrabold ${
                              isIn
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {isIn ? `+${log.delta}` : log.delta} {log.unit}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tech">
                            المتبقي: {log.stockAfter}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ================= MODAL 1: SMART QUICK ADD / EDIT ITEM ================= */}
      {showItemModal && (
        <div
          onClick={() => setShowItemModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveItemForm}
            className="w-full max-w-xl max-h-[90dvh] flex flex-col bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-blue-100 dark:border-[#303947] shrink-0">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                {editingItemId ? 'تعديل المادة' : 'إضافة سريعة للمخزن'}
              </h3>
              <button
                type="button"
                onClick={() => setShowItemModal(false)}
                className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
              {/* 1. Category Selector */}
              <div>
                <div className="font-extrabold text-slate-700 dark:text-slate-300 mb-1.5">
                  1. اختر الصنف (تظهر الحقول المناسبة تلقائياً)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {INVENTORY_CATEGORIES.map((cat) => {
                    const active = formCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleSelectFormCategory(cat.id)}
                        className={`p-2 rounded-xl border text-right cursor-pointer transition-colors ${
                          active
                            ? 'bg-blue-600 border-blue-500 text-white shadow-xs'
                            : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-800 dark:text-slate-200 hover:border-blue-400'
                        }`}
                      >
                        <div className="font-extrabold text-xs leading-tight">{cat.labelAr}</div>
                        <div
                          className={`text-[10px] mt-0.5 truncate ${
                            active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {cat.shortHintAr}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeCatConfig.isToolCategory && (
                <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-700/70 text-indigo-900 dark:text-indigo-200 font-bold flex items-center gap-2">
                  <Wrench className="w-4 h-4 shrink-0" />
                  <span>يُسجل هذا البند كـ «عدة / أداة ورشة» وليس كمادة مستهلكة.</span>
                </div>
              )}

              {/* 2. Category-Specific Smart Fields */}
              {activeCatConfig.fields.subType && (
                <div>
                  <label className="block font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                    {activeCatConfig.fields.subType.label}
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-1.5">
                    {activeCatConfig.fields.subType.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setFormSubType(opt)}
                        className={`px-2.5 py-1.5 rounded-lg border font-bold cursor-pointer ${
                          formSubType === opt
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={formSubType}
                    onChange={(e) => setFormSubType(e.target.value)}
                    placeholder="أو اكتب النوع..."
                    className="w-full px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-bold"
                  />
                </div>
              )}

              {activeCatConfig.fields.sizeOrGauge && (
                <div>
                  <label className="block font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                    {activeCatConfig.fields.sizeOrGauge.label}
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-1.5">
                    {activeCatConfig.fields.sizeOrGauge.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setFormSize(opt)}
                        className={`px-2.5 py-1.5 rounded-lg border font-bold cursor-pointer ${
                          formSize === opt
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={formSize}
                    onChange={(e) => setFormSize(e.target.value)}
                    placeholder="أو اكتب المقاس / المقطع / الأمبير..."
                    className="w-full px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-bold"
                  />
                </div>
              )}

              {activeCatConfig.fields.polarity && (
                <div>
                  <label className="block font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                    {activeCatConfig.fields.polarity.label}
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {activeCatConfig.fields.polarity.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setFormPolarity(opt)}
                        className={`py-2 rounded-xl border font-mono-tech font-extrabold cursor-pointer ${
                          formPolarity === opt
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeCatConfig.fields.color && (
                <div>
                  <label className="block font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                    {activeCatConfig.fields.color.label}
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-1.5">
                    {activeCatConfig.fields.color.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setFormColor(opt)}
                        className={`px-2.5 py-1.5 rounded-lg border font-bold cursor-pointer ${
                          formColor === opt
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block font-bold text-slate-700 dark:text-slate-300">
                  اسم المادة (يُكوّن تلقائياً إذا تركته فارغاً)
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder={`${formSubType || activeCatConfig.labelAr} ${formSize} ${formColor}`.trim()}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-bold"
                  />
                </label>

                {activeCatConfig.fields.brand && (
                  <label className="block font-bold text-slate-700 dark:text-slate-300">
                    الشركة
                    <input
                      type="text"
                      value={formBrand}
                      onChange={(e) => setFormBrand(e.target.value)}
                      placeholder="مثال: الفنار، شنايدر، LG..."
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-bold"
                    />
                  </label>
                )}

                {activeCatConfig.fields.model && (
                  <label className="block font-bold text-slate-700 dark:text-slate-300">
                    الموديل
                    <input
                      type="text"
                      value={formModel}
                      onChange={(e) => setFormModel(e.target.value)}
                      placeholder="مثال: Acti9 / كلاسيك..."
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-bold"
                    />
                  </label>
                )}
              </div>

              {/* Unit & Quantities */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <label className="block font-bold text-slate-700 dark:text-slate-300">
                  الوحدة
                  <select
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value as InventoryUnit)}
                    className="w-full mt-1 px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-bold"
                  >
                    {ALL_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block font-bold text-slate-700 dark:text-slate-300">
                  الكمية الموجودة
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={formStockQty}
                    onChange={(e) => setFormStockQty(e.target.value)}
                    className="w-full mt-1 px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech font-extrabold"
                  />
                </label>

                <label className="block font-bold text-slate-700 dark:text-slate-300">
                  الحد الأدنى للتنبيه
                  <input
                    type="number"
                    min={0}
                    value={formMinThreshold}
                    onChange={(e) => setFormMinThreshold(e.target.value)}
                    className="w-full mt-1 px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech font-extrabold"
                  />
                </label>

                <label className="block font-bold text-slate-700 dark:text-slate-300">
                  الكمية المطلوبة
                  <input
                    type="number"
                    min={0}
                    value={formRequiredQty}
                    onChange={(e) => setFormRequiredQty(e.target.value)}
                    className="w-full mt-1 px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech font-extrabold"
                  />
                </label>
              </div>

              {activeCatConfig.fields.metersPerUnit && (
                <label className="block font-bold text-slate-700 dark:text-slate-300">
                  عدد الأمتار في الوحدة الواحدة (مثال: الرول 100م أو اللفة 50م)
                  <input
                    type="number"
                    min={1}
                    value={formMetersPerUnit}
                    onChange={(e) => setFormMetersPerUnit(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech font-bold"
                  />
                </label>
              )}

              {/* Optional Prices, Supplier, Purchase Date & Photo */}
              <div className="pt-2 border-t border-blue-100 dark:border-[#303947] grid grid-cols-2 gap-2.5">
                <label className="block font-bold text-slate-700 dark:text-slate-300">
                  سعر الشراء (اختياري)
                  <input
                    type="number"
                    min={0}
                    value={formBuyPrice}
                    onChange={(e) => setFormBuyPrice(e.target.value)}
                    placeholder="د.ع"
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech"
                  />
                </label>
                <label className="block font-bold text-slate-700 dark:text-slate-300">
                  سعر البيع (اختياري)
                  <input
                    type="number"
                    min={0}
                    value={formSellPrice}
                    onChange={(e) => setFormSellPrice(e.target.value)}
                    placeholder="د.ع"
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech"
                  />
                </label>
                <label className="block font-bold text-slate-700 dark:text-slate-300">
                  اسم المورد
                  <input
                    type="text"
                    value={formSupplier}
                    onChange={(e) => setFormSupplier(e.target.value)}
                    placeholder="اسم المحل أو الوكيل"
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-bold"
                  />
                </label>
                <label className="block font-bold text-slate-700 dark:text-slate-300">
                  تاريخ آخر شراء
                  <input
                    type="date"
                    value={formLastPurchaseDate}
                    onChange={(e) => setFormLastPurchaseDate(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech"
                  />
                </label>
              </div>

              <label className="block font-bold text-slate-700 dark:text-slate-300">
                ملاحظات
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="أي تفاصيل أو مكان التخزين..."
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-bold"
                />
              </label>

              {/* Material Photo */}
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947]">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const compressed = await compressImageFile(f);
                      setFormImageDataUrl(compressed);
                    } catch {
                      showToast('تعذر قراءة الصورة');
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-slate-800 dark:text-slate-100 font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-blue-600" />
                  <span>{formImageDataUrl ? 'تغيير صورة المادة' : 'إرفاق صورة المادة'}</span>
                </button>
                {formImageDataUrl && (
                  <div className="flex items-center gap-2">
                    <img
                      src={formImageDataUrl}
                      alt="معاينة"
                      className="w-10 h-10 rounded-lg object-cover border border-blue-200"
                    />
                    <button
                      type="button"
                      onClick={() => setFormImageDataUrl(undefined)}
                      className="text-red-600 font-bold cursor-pointer"
                    >
                      إزالة
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="p-3 border-t border-blue-100 dark:border-[#303947] flex gap-2 shrink-0">
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
              >
                {editingItemId ? 'حفظ التعديلات' : 'حفظ المادة في المخزن'}
              </button>
              <button
                type="button"
                onClick={() => setShowItemModal(false)}
                className="px-4 py-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL 2: NEW PROJECT MATERIALS LIST ================= */}
      {showNewProjectPrompt && (
        <div
          onClick={() => setShowNewProjectPrompt(false)}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateProjectList}
            className="w-full max-w-sm bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 space-y-3 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                إنشاء قائمة مواد لمشروع
              </h3>
              <button
                type="button"
                onClick={() => setShowNewProjectPrompt(false)}
                className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {savedProjects.length > 0 && (
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                الربط بمشروع محفوظ (اختياري)
                <select
                  value={linkedSavedProjId}
                  onChange={(e) => {
                    setLinkedSavedProjId(e.target.value);
                    const found = savedProjects.find((p) => p.id === e.target.value);
                    if (found && !newProjName.trim()) {
                      setNewProjName(found.nameAr);
                    }
                  }}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-bold"
                >
                  <option value="">-- بدون ربط / اسم مخصص --</option>
                  {savedProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nameAr} {p.customerName ? `(${p.customerName})` : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block font-bold text-slate-700 dark:text-slate-300">
              اسم المشروع
              <input
                type="text"
                autoFocus
                required
                value={newProjName}
                onChange={(e) => setNewProjName(e.target.value)}
                placeholder="مثال: بيت أبو علي - الطابق الأول"
                className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-bold"
              />
            </label>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold cursor-pointer"
            >
              إنشاء القائمة
            </button>
          </form>
        </div>
      )}

      {/* ================= MODAL 3: ADD STOCK ITEM TO PROJECT ================= */}
      {showAddLineModal && (
        <div
          onClick={() => setShowAddLineModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddStockItemToProject}
            className="w-full max-w-sm bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 space-y-3 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                إضافة مادة من المخزن للمشروع
              </h3>
              <button
                type="button"
                onClick={() => setShowAddLineModal(false)}
                className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block font-bold text-slate-700 dark:text-slate-300">
              اختر المادة
              <select
                value={selectedStockItemIdForProject}
                onChange={(e) => setSelectedStockItemIdForProject(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-bold"
              >
                {items
                  .filter((it) => !it.isTool)
                  .map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} (متوفر: {it.stockQty} {it.unit})
                    </option>
                  ))}
              </select>
            </label>

            <label className="block font-bold text-slate-700 dark:text-slate-300">
              الكمية الأساسية (يُضاف لها الهدر للأسلاك والأنابيب تلقائياً)
              <input
                type="number"
                min={1}
                value={projectLineQty}
                onChange={(e) => setProjectLineQty(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-mono-tech font-extrabold"
              />
            </label>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold cursor-pointer"
            >
              إضافة للمشروع
            </button>
          </form>
        </div>
      )}

      {/* ================= MODAL 4: CONFIRMATION FOR AUTO-IMPORT FROM POINTS & CEILING ================= */}
      {importSuggestions && (
        <div
          onClick={() => setImportSuggestions(null)}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[88dvh] flex flex-col bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-blue-100 dark:border-[#303947] shrink-0">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Upload className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>مراجعة وتأكيد المواد المستوردة</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  تمت قراءة البنود من حاسبة النقاط ومخطط السقف — عدّل الكميات قبل الإضافة
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportSuggestions(null)}
                className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2 text-xs">
              {importSuggestions.map((s) => (
                <div
                  key={s.key}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                    s.selected
                      ? 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-300 dark:border-blue-700'
                      : 'bg-slate-50 dark:bg-[#181c22] border-slate-200 dark:border-[#2a313d] opacity-60'
                  }`}
                >
                  <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={s.selected}
                      onChange={() =>
                        setImportSuggestions((prev) =>
                          prev
                            ? prev.map((x) =>
                                x.key === s.key ? { ...x, selected: !x.selected } : x
                              )
                            : null
                        )
                      }
                      className="accent-blue-600 w-4 h-4 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-extrabold text-slate-900 dark:text-white truncate">
                        {s.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        المصدر: {s.sourceLabel} · {INVENTORY_CATEGORY_MAP[s.category].labelAr}
                      </div>
                    </div>
                  </label>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min={0}
                      value={s.qty}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setImportSuggestions((prev) =>
                          prev
                            ? prev.map((x) => (x.key === s.key ? { ...x, qty: val } : x))
                            : null
                        );
                      }}
                      className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] font-mono-tech font-extrabold text-center"
                    />
                    <span className="font-bold text-slate-600 dark:text-slate-300 w-10">
                      {s.unit}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 border-t border-blue-100 dark:border-[#303947] flex gap-2 shrink-0">
              <button
                type="button"
                onClick={handleConfirmImportSuggestions}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
              >
                تأكيد وإضافة لقائمة المشروع
              </button>
              <button
                type="button"
                onClick={() => setImportSuggestions(null)}
                className="px-4 py-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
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
