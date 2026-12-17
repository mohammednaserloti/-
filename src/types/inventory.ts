export type InventoryCategoryId =
  | 'wires'
  | 'pipes'
  | 'boxes'
  | 'points_switches'
  | 'breakers'
  | 'panels'
  | 'lighting'
  | 'fans_cooling'
  | 'earthing'
  | 'telecom_cctv'
  | 'solar_materials'
  | 'consumables'
  | 'tools';

export type InventoryUnit = 'قطعة' | 'متر' | 'لفة' | 'رول' | 'علبة';

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategoryId;
  subType?: string;
  polarity?: string;
  brand?: string;
  model?: string;
  sizeOrGauge?: string;
  color?: string;
  unit: InventoryUnit;
  metersPerUnit?: number;
  stockQty: number;
  minThreshold: number;
  requiredQty: number;
  buyPrice?: number;
  sellPrice?: number;
  supplier?: string;
  lastPurchaseDate?: string;
  notes?: string;
  imageDataUrl?: string;
  isTool?: boolean;
  updatedAt: string;
}

export interface InventoryProjectLine {
  id: string;
  itemId?: string;
  name: string;
  category: InventoryCategoryId;
  unit: InventoryUnit;
  sizeOrGauge?: string;
  color?: string;
  brand?: string;
  supplier?: string;
  baseQty: number;
  wastePercentApplied: number;
  finalQty: number;
  disbursedQty: number;
  buyPrice?: number;
  sellPrice?: number;
  source?: 'manual' | 'points' | 'ceiling';
}

export interface InventoryProjectList {
  id: string;
  projectName: string;
  linkedProjectId?: string;
  customerName?: string;
  wastePercent: number;
  lines: InventoryProjectLine[];
  updatedAt: string;
}

export type InventoryLogType = 'in' | 'out' | 'project_disburse' | 'purchase' | 'adjust';

export interface InventoryLogEntry {
  id: string;
  itemId: string;
  itemName: string;
  category: InventoryCategoryId;
  unit: InventoryUnit;
  type: InventoryLogType;
  delta: number;
  stockAfter: number;
  note: string;
  projectOrSupplier?: string;
  timestamp: string;
}

export interface SuggestedImportMaterial {
  key: string;
  selected: boolean;
  source: 'points' | 'ceiling';
  sourceLabel: string;
  name: string;
  category: InventoryCategoryId;
  unit: InventoryUnit;
  sizeOrGauge?: string;
  subType?: string;
  qty: number;
  matchedItemId?: string;
}
