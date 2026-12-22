import type { AppSectionId } from './projectStore';
import type { BottomNavTab } from '../components/BottomTaskBar';

export interface NavEntry {
  showStartScreen: boolean;
  bottomTab: BottomNavTab;
  section: AppSectionId;
  activeWorkName?: string;
  showCircuitsHub?: boolean;
  scrollTop?: number;
  clientKey?: string | null;
}

const navStack: NavEntry[] = [];
const scrollStateMap = new Map<string, number>();
const filterStateMap = new Map<string, unknown>();

export function pushNavEntry(entry: NavEntry): void {
  const prev = navStack[navStack.length - 1];
  if (
    prev &&
    prev.showStartScreen === entry.showStartScreen &&
    prev.bottomTab === entry.bottomTab &&
    prev.section === entry.section
  ) {
    navStack[navStack.length - 1] = { ...prev, ...entry };
    return;
  }
  navStack.push(entry);
  if (navStack.length > 24) {
    navStack.shift();
  }
}

export function popNavEntry(): NavEntry | null {
  return navStack.pop() ?? null;
}

export function peekNavEntry(): NavEntry | null {
  return navStack[navStack.length - 1] ?? null;
}

export function clearNavStack(): void {
  navStack.length = 0;
}

export function saveSectionScroll(key: string, scrollTop: number): void {
  if (!Number.isFinite(scrollTop) || scrollTop < 0) return;
  scrollStateMap.set(key, scrollTop);
}

export function loadSectionScroll(key: string): number {
  return scrollStateMap.get(key) ?? 0;
}

export function saveSectionFilterState<T>(key: string, value: T): void {
  filterStateMap.set(key, value);
}

export function loadSectionFilterState<T>(key: string, fallback: T): T {
  if (!filterStateMap.has(key)) return fallback;
  return filterStateMap.get(key) as T;
}
