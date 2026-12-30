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
          className="fixed bottom-0 left-1/2 -translate-x-1/2 z-40 flex items-center justify-center w-14 h-7 rounded-t-2xl bg-white/55 dark:bg-[#141922]/55 backdrop-blur-xl backdrop-saturate-150 border border-b-0 border-white/75 dark:border-white/20 text-blue-600 dark:text-blue-400 shadow-[0_-6px_20px_rgba(15,23,42,0.14)] hover:h-8 transition-all cursor-pointer print:hidden"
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
              className="pointer-events-auto flex items-center justify-center w-12 h-5 rounded-t-xl bg-white/55 dark:bg-[#141922]/55 backdrop-blur-xl border border-b-0 border-white/70 dark:border-white/20 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer shadow-xs"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="pointer-events-auto relative px-2 sm:px-3 pb-2.5 pt-2 bg-white/48 dark:bg-[#10151d]/48 supports-[backdrop-filter]:bg-white/38 dark:supports-[backdrop-filter]:bg-[#10151d]/38 backdrop-blur-2xl backdrop-saturate-180 border-t border-white/75 dark:border-white/15 shadow-[0_-10px_32px_rgba(15,23,42,0.10),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_-10px_32px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.12)]">
          {/* Subtle top specular glass sheen */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/95 to-transparent dark:via-white/35" />

          <div className="max-w-2xl mx-auto grid grid-cols-5 gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = isTabActive(item.id);

              const activeStyles: Record<
                'home' | 'market' | 'calc' | 'electricians' | 'account',
                {
                  circle: string;
                  label: string;
                  dot: string;
                  pill: string;
                }
              > = {
                home: {
                  circle:
                    'bg-gradient-to-br from-blue-500 to-blue-700 border-blue-300/80 dark:border-blue-400/70 text-white shadow-[0_6px_18px_rgba(37,99,235,0.42)]',
                  label: 'text-blue-700 dark:text-blue-300 font-extrabold',
                  dot: 'bg-blue-600 dark:bg-blue-400',
                  pill: 'bg-blue-500/12 dark:bg-blue-400/15 border-blue-400/35 dark:border-blue-400/30',
                },
                market: {
                  circle:
                    'bg-gradient-to-br from-emerald-500 to-teal-600 border-emerald-300/80 dark:border-emerald-400/70 text-white shadow-[0_6px_18px_rgba(16,185,129,0.42)]',
                  label: 'text-emerald-700 dark:text-emerald-300 font-extrabold',
                  dot: 'bg-emerald-600 dark:bg-emerald-400',
                  pill: 'bg-emerald-500/12 dark:bg-emerald-400/15 border-emerald-400/35 dark:border-emerald-400/30',
                },
                calc: {
                  circle:
                    'bg-gradient-to-br from-violet-500 to-indigo-600 border-violet-300/80 dark:border-violet-400/70 text-white shadow-[0_6px_18px_rgba(99,102,241,0.42)]',
                  label: 'text-violet-700 dark:text-violet-300 font-extrabold',
                  dot: 'bg-violet-600 dark:bg-violet-400',
                  pill: 'bg-violet-500/12 dark:bg-violet-400/15 border-violet-400/35 dark:border-violet-400/30',
                },
                electricians: {
                  circle:
                    'bg-gradient-to-br from-amber-500 to-orange-600 border-amber-300/80 dark:border-amber-400/70 text-white shadow-[0_6px_18px_rgba(245,158,11,0.42)]',
                  label: 'text-amber-700 dark:text-amber-300 font-extrabold',
                  dot: 'bg-amber-600 dark:bg-amber-400',
                  pill: 'bg-amber-500/12 dark:bg-amber-400/15 border-amber-400/35 dark:border-amber-400/30',
                },
                account: {
                  circle:
                    'bg-gradient-to-br from-sky-500 to-cyan-600 border-sky-300/80 dark:border-sky-400/70 text-white shadow-[0_6px_18px_rgba(14,165,233,0.42)]',
                  label: 'text-sky-700 dark:text-sky-300 font-extrabold',
                  dot: 'bg-sky-600 dark:bg-sky-400',
                  pill: 'bg-sky-500/12 dark:bg-sky-400/15 border-sky-400/35 dark:border-sky-400/30',
                },
              };

              const accent = activeStyles[item.id];

              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  title={item.label}
                  onClick={() => {
                    if (item.id === 'calc') {
                      setCalcOverlayOpen((open) => !open);
                    } else {
                      setCalcOverlayOpen(false);
                      onSelectTab(item.id);
                    }
                  }}
                  className={`pointer-events-auto group relative flex flex-col items-center justify-center gap-1 py-1.5 px-1 min-h-[48px] rounded-2xl border transition-all duration-200 active:scale-95 cursor-pointer whitespace-nowrap ${
                    isActive
                      ? `${accent.pill} -translate-y-0.5 backdrop-blur-md shadow-sm`
                      : 'bg-transparent border-transparent hover:bg-white/35 dark:hover:bg-white/8'
                  }`}
                >
                  <span
                    className={`w-10 h-10 rounded-full border flex items-center justify-center transition-all duration-200 ${
                      isActive
                        ? `${accent.circle} scale-105`
                        : 'bg-white/50 dark:bg-white/10 border-white/75 dark:border-white/20 text-slate-700 dark:text-slate-200 shadow-[0_2px_8px_rgba(15,23,42,0.06)] backdrop-blur-md group-hover:bg-white/70 dark:group-hover:bg-white/18 group-hover:scale-105'
                    }`}
                  >
                    <Icon
                      className={`w-[18px] h-[18px] transition-colors ${
                        isActive ? 'text-white' : 'text-slate-700 dark:text-slate-200'
                      }`}
                    />
                  </span>
                  <span
                    className={`text-[10px] sm:text-[11px] leading-snug whitespace-nowrap max-w-full transition-colors ${
                      isActive
                        ? accent.label
                        : 'text-slate-700/90 dark:text-slate-300 font-semibold'
                    }`}
                  >
                    {item.label}
                  </span>
                  {isActive && (
                    <span
                      className={`w-4 h-0.5 rounded-full ${accent.dot} mt-0.5 transition-all`}
                    />
                  )}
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
