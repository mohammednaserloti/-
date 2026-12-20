import React, { useEffect, useState } from 'react';
import {
  Calculator,
  ChevronDown,
  ChevronUp,
  Home,
  Store,
  UserCircle2,
  Users,
} from 'lucide-react';
import { useKeyboardOpen } from '../utils/useKeyboardOpen';
import { useSubBackHandler } from '../utils/subBackRegistry';
import { MathCalculatorModal } from './MathCalculatorModal';

export type BottomNavTab =
  | 'home'
  | 'market'
  | 'electricians'
  | 'account'
  | 'recent'
  | 'favorites'
  | 'settings';

interface BottomTaskBarProps {
  activeTab: BottomNavTab;
  isInWorkspace: boolean;
  workspaceKey?: string;
  isAtStartScreen?: boolean;
  isCircuitsHubOpen?: boolean;
  isMathCalcOpen?: boolean;
  activeSection?: string;
  onSelectTab: (tab: BottomNavTab) => void;
  onOpenMathCalc?: () => void;
}

export const BottomTaskBar: React.FC<BottomTaskBarProps> = ({
  activeTab,
  isInWorkspace,
  workspaceKey,
  isAtStartScreen = false,
  isCircuitsHubOpen = false,
  activeSection,
  onSelectTab,
}) => {
  const [workspaceBarOpen, setWorkspaceBarOpen] = useState(!isInWorkspace);
  const [calcOverlayOpen, setCalcOverlayOpen] = useState(false);

  useSubBackHandler(calcOverlayOpen, () => setCalcOverlayOpen(false));

  useEffect(() => {
    if (!isInWorkspace) {
      setWorkspaceBarOpen(true);
      return;
    }
    setWorkspaceBarOpen(true);
    const t = window.setTimeout(() => {
      setWorkspaceBarOpen(false);
    }, 60);
    return () => window.clearTimeout(t);
  }, [isInWorkspace, workspaceKey]);

  const isKeyboardOpen = useKeyboardOpen();
  const isVisible = (!isInWorkspace || workspaceBarOpen) && !isKeyboardOpen;

  const navItems: {
    id: 'home' | 'market' | 'calc' | 'electricians' | 'account';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'home', label: 'الرئيسية', icon: Home },
    { id: 'market', label: 'السوق', icon: Store },
    { id: 'calc', label: 'الحاسبة', icon: Calculator },
    { id: 'electricians', label: 'الكهربائيين', icon: Users },
    { id: 'account', label: 'حسابي', icon: UserCircle2 },
  ];

  const isTabActive = (id: 'home' | 'market' | 'calc' | 'electricians' | 'account') => {
    if (id === 'calc') return calcOverlayOpen || (!isAtStartScreen && activeSection === 'math_calc');
    if (id === 'market') return !isAtStartScreen && activeSection === 'market';
    if (id === 'electricians') return !isAtStartScreen && activeSection === 'electricians';
    if (id === 'account') {
      return isAtStartScreen && (activeTab === 'account' || activeTab === 'settings');
    }
    return (
      isAtStartScreen &&
      !isCircuitsHubOpen &&
      (activeTab === 'home' || activeTab === 'recent' || activeTab === 'favorites')
    );
  };

  return (
    <>
      {isInWorkspace && !workspaceBarOpen && !isKeyboardOpen && (
        <button
          type="button"
          onClick={() => setWorkspaceBarOpen(true)}
          title="إظهار شريط المهام"
          aria-label="إظهار شريط المهام"
          className="fixed bottom-0 left-1/2 -translate-x-1/2 z-40 flex items-center justify-center w-14 h-7 rounded-t-2xl bg-white/95 dark:bg-[#222831]/95 border border-b-0 border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 shadow-[0_-4px_16px_rgba(15,23,42,0.16)] hover:h-8 transition-all cursor-pointer print:hidden"
        >
          <ChevronUp className="w-4 h-4" />
        </button>
      )}

      <nav
        aria-label="شريط المهام السفلي"
        className={`fixed inset-x-0 bottom-0 z-40 print:hidden pointer-events-none ${
          isKeyboardOpen
            ? 'hidden'
            : isInWorkspace
            ? `transition-all duration-500 ease-in-out ${
                isVisible ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0'
              }`
            : 'translate-y-0 opacity-100'
        }`}
      >
        {isInWorkspace && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setWorkspaceBarOpen(false)}
              title="إخفاء شريط المهام"
              aria-label="إخفاء شريط المهام"
              className="pointer-events-auto flex items-center justify-center w-12 h-5 rounded-t-xl bg-white/90 dark:bg-[#222831]/90 border border-b-0 border-blue-200 dark:border-[#303947] text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer shadow-xs"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="h-[1.5px] w-full bg-gradient-to-r from-white/35 via-white/95 to-white/35 dark:from-white/15 dark:via-white/35 dark:to-white/15" />

        <div className="pointer-events-auto bg-[#e6effd] dark:bg-[#171c24] px-1.5 sm:px-3 pb-2 pt-1.5 shadow-[0_-6px_20px_rgba(15,23,42,0.06)] dark:shadow-[0_-6px_20px_rgba(0,0,0,0.35)]">
          <div className="max-w-2xl mx-auto grid grid-cols-5 gap-0.5 sm:gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = isTabActive(item.id);

              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.label}
                  title={item.label}
                  onClick={() => {
                    if (item.id === 'calc') {
                      setCalcOverlayOpen((open) => !open);
                    } else {
                      setCalcOverlayOpen(false);
                      onSelectTab(item.id);
                    }
                  }}
                  className={`pointer-events-auto group flex flex-col items-center justify-center gap-1 py-1 min-h-[44px] transition-transform active:scale-95 cursor-pointer whitespace-nowrap bg-transparent border-0 ${
                    isActive ? '-translate-y-0.5' : ''
                  }`}
                >
                  <span
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 group-hover:scale-110 backdrop-blur-md ${
                      item.id === 'calc' && isActive
                        ? 'bg-blue-600 border border-blue-400 text-white shadow-[0_4px_14px_rgba(37,99,235,0.35)] scale-110'
                        : isActive
                        ? 'bg-white/85 dark:bg-white/25 border border-white dark:border-white/50 shadow-[0_4px_14px_rgba(37,99,235,0.18)] scale-110'
                        : 'bg-white/55 dark:bg-white/12 border border-white/80 dark:border-white/25 shadow-[0_2px_8px_rgba(15,23,42,0.06)] group-hover:bg-white/75 dark:group-hover:bg-white/22'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 transition-colors ${
                        item.id === 'calc' && isActive
                          ? 'text-white'
                          : isActive
                          ? 'text-blue-600 dark:text-white'
                          : 'text-slate-700/90 dark:text-white/85'
                      }`}
                    />
                  </span>
                  <span
                    className={`text-[10px] sm:text-[11px] leading-none truncate max-w-full ${
                      isActive
                        ? 'text-blue-600 dark:text-white font-extrabold'
                        : 'text-slate-600 dark:text-slate-300 font-semibold'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Persistent Floating Math Calculator Overlay accessible from any section */}
      <MathCalculatorModal
        open={calcOverlayOpen}
        onClose={() => setCalcOverlayOpen(false)}
      />
    </>
  );
};
