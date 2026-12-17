export type PanelBoardKind = 'home_db' | 'main_ats' | 'industrial_3p';

export type PanelModuleType =
  | 'main_mcb_2p'
  | 'main_mcb_4p'
  | 'rccb_2p'
  | 'rccb_4p'
  | 'voltage_guard'
  | 'mcb_1p_10a'
  | 'mcb_1p_16a'
  | 'mcb_1p_20a'
  | 'mcb_1p_25a'
  | 'mcb_1p_32a'
  | 'mcb_3p_32a'
  | 'ats_changeover'
  | 'contactor_rail'
  | 'phase_relay'
  | 'digital_meter'
  | 'pilot_lamp';

export interface PanelModuleDef {
  type: PanelModuleType;
  nameAr: string;
  shortCode: string;
  category: 'main' | 'protection' | 'branch' | 'control';
  dinWidthModules: number; // 1 = 18mm standard DIN slot
  defaultAmps: number;
  defaultWireMm2: number;
  color: string;
  defaultCircuitName: string;
  notesAr: string;
}

export interface PlacedPanelModule {
  id: string;
  type: PanelModuleType;
  railIndex: number; // 0, 1, 2
  circuitName: string;
  ratedAmps: number;
  wireMm2: number;
  estimatedLoadAmps: number;
  phase: 'L1' | 'L2' | 'L3';
  on: boolean;
}

export interface PanelAccessoryItem {
  id: string;
  nameAr: string;
  unitAr: string;
  qty: number;
  checked: boolean;
  noteAr?: string;
}

export interface PanelSavedPayload {
  titleAr: string;
  boardKind: PanelBoardKind;
  mountType: 'flush' | 'surface_ip65';
  totalSlots: 12 | 18 | 24 | 36;
  modules: PlacedPanelModule[];
  hasNeutralBar: boolean;
  hasEarthBar: boolean;
  hasCombBusbar: boolean;
  customAccessories: PanelAccessoryItem[];
}
