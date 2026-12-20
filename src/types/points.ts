import { getBrandingFooterText } from '../config/branding';

export interface PointCatalogItem {
  id: string;
  number: number;
  nameAr: string;
  /** Primary points value; null when "حسب الاتفاق" */
  basePoints: number | null;
  /** Optional second value after '/' (e.g. 2/2.5) */
  altPoints?: number;
  /** Unit type: count (عدد) or meters (متر) */
  unit: 'count' | 'meter';
  /** Number of meters per basePoints (e.g. 1, 2, or 3) */
  unitStep?: number;
  isAgreedByContract?: boolean;
  isCustom?: boolean;
}

export interface ProjectPointEntry {
  id: string;
  catalogId: string;
  number: number;
  nameAr: string;
  quantity: number; // count or meters
  unit: 'count' | 'meter';
  unitStep: number;
  selectedPointsPerUnit: number; // chosen from basePoints or altPoints, or agreed custom points
  isAgreedByContract: boolean;
  agreedFixedAmount?: number; // optional lump sum when "حسب الاتفاق"
  heightMeters: number; // >5 => x3, >8 => x5 automatically
  noteAr?: string;
}

export const ATTRIBUTION_TEXT = getBrandingFooterText();
