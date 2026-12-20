import React from 'react';
import { Building2, Check, Home, Wrench, X } from 'lucide-react';
import { APP_NAME, getDeveloperAttributionText } from '../config/branding';
import {
  UserRole,
  USER_ROLE_DESCRIPTIONS_AR,
  USER_ROLE_LABELS_AR,
} from '../types/roles';

interface RoleSelectModalProps {
  currentRole?: UserRole | null;
  allowClose?: boolean;
  onSelectRole: (role: UserRole) => void;
  onClose?: () => void;
}

const ROLE_OPTIONS: {
  id: UserRole;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
  ringClass: string;
}[] = [
  {
    id: 'electrician',
    icon: Wrench,
    accentClass: 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white',
    ringClass: 'hover:border-blue-500',
  },
  {
    id: 'company',
    icon: Building2,
    accentClass: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white',
    ringClass: 'hover:border-emerald-500',
  },
  {
    id: 'homeowner',
    icon: Home,
    accentClass: 'bg-gradient-to-br from-amber-500 to-orange-500 text-white',
    ringClass: 'hover:border-amber-500',
  },
];

export const RoleSelectModal: React.FC<RoleSelectModalProps> = ({
  currentRole,
  allowClose = false,
  onSelectRole,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      dir="rtl"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-3xl p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              شلون تحب تستخدم {APP_NAME}؟
            </h2>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
              اختر نوع حسابك حتى نرتّب لك الأقسام المناسبة. تكدر تغيّره بأي وقت من الإعدادات.
            </p>
          </div>
          {allowClose && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="p-1.5 rounded-xl bg-slate-100 dark:bg-[#1a1f27] text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {ROLE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const isSelected = currentRole === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectRole(opt.id)}
                className={`w-full text-right flex items-center gap-3 p-3.5 rounded-2xl border-2 transition-all active:scale-[0.99] cursor-pointer ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                    : `border-slate-200 dark:border-[#303947] bg-slate-50/60 dark:bg-[#181c22] ${opt.ringClass}`
                }`}
              >
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${opt.accentClass}`}
                >
                  <Icon className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>{USER_ROLE_LABELS_AR[opt.id]}</span>
                    {isSelected && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-blue-600 dark:text-blue-400">
                        <Check className="w-3.5 h-3.5" />
                        الحالي
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {USER_ROLE_DESCRIPTIONS_AR[opt.id]}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <p className="text-[10px] font-semibold text-center text-slate-400">
          {getDeveloperAttributionText()}
        </p>
      </div>
    </div>
  );
};
