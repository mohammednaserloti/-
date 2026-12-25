import React, { useState } from 'react';
import { AlertTriangle, Building2, Check, Home, Wrench, X } from 'lucide-react';
import { APP_NAME, getDeveloperAttributionText } from '../config/branding';
import {
  UserRole,
  USER_ROLE_DESCRIPTIONS_AR,
  USER_ROLE_LABELS_AR,
} from '../types/roles';

interface RoleSelectModalProps {
  currentRole?: UserRole | null;
  allowClose?: boolean;
  isPrivilegedOwner?: boolean;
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
  isPrivilegedOwner = false,
  onSelectRole,
  onClose,
}) => {
  const [confirmRole, setConfirmRole] = useState<UserRole | null>(null);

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
              اختر نوع حسابك حتى نرتّب لك الأقسام المناسبة لك.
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

        {!isPrivilegedOwner && (
          <div className="flex items-start gap-2 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/80 dark:border-amber-500/40 text-xs font-bold text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <span>
              ملاحظة مهمة: اختيار نوع الحساب (كهربائي / شركة / صاحب منزل) يكون{' '}
              <span className="underline">لمرة واحدة فقط</span> ولا يمكن تغييره لاحقاً من الإعدادات.
            </span>
          </div>
        )}

        {confirmRole ? (
          <div className="space-y-4 py-1">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#181c22] border border-blue-200 dark:border-[#303947] text-center space-y-2">
              <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                تأكيد اختيار نوع الحساب
              </div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 leading-relaxed">
                هل أنت متأكد من المتابعة بحساب{' '}
                <span className="font-extrabold text-blue-600 dark:text-blue-400">
                  «{USER_ROLE_LABELS_AR[confirmRole]}»
                </span>
                ؟
                {!isPrivilegedOwner && ' لن تتمكن من تغيير نوع الحساب بعد التأكيد.'}
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onSelectRole(confirmRole)}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
              >
                نعم، تأكيد الاختيار
              </button>
              <button
                type="button"
                onClick={() => setConfirmRole(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#181c22] border border-slate-200 dark:border-[#303947] text-slate-700 dark:text-slate-200 text-xs font-extrabold cursor-pointer"
              >
                رجوع
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {ROLE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isSelected = currentRole === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    if (isPrivilegedOwner) onSelectRole(opt.id);
                    else setConfirmRole(opt.id);
                  }}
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
        )}

        <p className="text-[10px] font-semibold text-center text-slate-400">
          {getDeveloperAttributionText()}
        </p>
      </div>
    </div>
  );
};
