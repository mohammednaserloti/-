/**
 * Lightweight global save confirmation toast bus.
 * Debounces rapid continuous edits (e.g. dragging elements) so users get
 * one clean "تم الحفظ" confirmation once changes settle.
 */
export const SAVE_TOAST_EVENT = 'electrician_save_toast';

export interface SaveToastDetail {
  message: string;
}

export function emitSaveToast(_message = 'تم الحفظ', _debounceMs = 0): void {
  // Intentionally disabled: user prefers unsaved-changes confirmation (حذف / حفظ / بقاء) on exit
  // rather than a toast notification after every edit.
}
