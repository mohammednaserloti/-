export type CeilingWorkflowStage = 'ceiling' | 'finishing' | 'closure';

export type CeilingElementType =
  | 'lighting_junction'
  | 'profile_led'
  | 'fan_junction'
  | 'ac_pipe'
  | 'satellite_pipe'
  | 'camera_pipe'
  | 'power_drop'
  | 'sub_board'
  | 'main_panel'
  // Stage 2: Wall Finishing Elements (التشطيب على الحوائط)
  | 'wall_socket'
  | 'wall_switch'
  | 'wall_tv'
  | 'wall_data'
  | 'wall_ac_switch'
  | 'wall_sconce'
  | 'wall_intercom'
  | 'wall_conduit'
  // Stage 3: Final Closure Elements (التقفيل النهائي)
  | 'trim_faceplate'
  | 'trim_fixture';

export type AnyCeilingElementType = CeilingElementType | (string & {});

export interface CeilingElementDef {
  type: AnyCeilingElementType;
  nameAr: string;
  shortCode: string;
  color: string;
  layerCategory: 'power' | 'signal' | 'lighting' | 'wall' | 'closure';
  stage: CeilingWorkflowStage;
  defaultHeightM?: number; // Mounting height above floor in meters for wall elements
  isCustom?: boolean;
}

export interface CustomCeilingElementMeta {
  nameAr: string;
  shortCode: string;
  color: string;
  layerCategory: 'power' | 'signal' | 'lighting' | 'wall' | 'closure';
  stage: CeilingWorkflowStage;
}

export interface CeilingRoom {
  id: string;
  nameAr: string;
  xM: number;
  yM: number;
  widthM: number;
  lengthM: number;
  heightM?: number;
}

export interface CeilingWall {
  id: string;
  nameAr: string;
  xM: number;
  yM: number;
  lengthM: number;
  orientation: 'horizontal' | 'vertical';
  heightM: number;
}

export interface CeilingElement {
  id: string;
  type: AnyCeilingElementType;
  xM: number;
  yM: number;
  label: string;
  lengthM?: number; // For profile_led linear length
  mountHeightM?: number; // For wall-mounted elements (meters from floor)
  stage?: CeilingWorkflowStage;
  customMeta?: CustomCeilingElementMeta;
}

export type PipeRouteMode = 'straight' | 'curved' | 'ortho';

export type PipeTypeId =
  | 'main_feed'
  | 'drop'
  | 'lighting'
  | 'sockets'
  | 'ac_heavy'
  | 'signal_data'
  | 'earth'
  | 'custom_line';

export interface PipeTypeDef {
  id: PipeTypeId;
  nameAr: string;
  shortAr: string;
  color: string;
  kind: 'power' | 'signal';
  dashed?: boolean;
}

export interface PipePath {
  id: string;
  kind: 'power' | 'signal';
  pipeTypeId?: PipeTypeId;
  color?: string;
  points: { xM: number; yM: number }[];
  labelAr: string;
  routeMode?: PipeRouteMode;
  controlPoint?: { xM: number; yM: number };
}

export interface PrePourCheckItem {
  id: string;
  textAr: string;
  checked: boolean;
  stage?: CeilingWorkflowStage;
}
