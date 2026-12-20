/**
 * Lightweight bridge tracking the last focused numeric input element so the
 * persistent Math Calculator can send its calculated result straight into the
 * active price / quantity field in any section.
 */

let lastNumericInput: HTMLInputElement | null = null;
let initialized = false;

export function initNumericInputTracker(): void {
  if (initialized || typeof document === 'undefined') return;
  initialized = true;
  document.addEventListener(
    'focusin',
    (e) => {
      const target = e.target;
      if (
        target instanceof HTMLInputElement &&
        !target.readOnly &&
        !target.disabled &&
        (target.type === 'number' ||
          target.inputMode === 'decimal' ||
          target.inputMode === 'numeric') &&
        !target.closest('[data-math-calc-modal="true"]')
      ) {
        lastNumericInput = target;
      }
    },
    true
  );
}

export function hasActiveNumericTarget(): boolean {
  return Boolean(lastNumericInput && document.body.contains(lastNumericInput));
}

export function sendValueToActiveNumericField(value: number | string): boolean {
  if (!lastNumericInput || !document.body.contains(lastNumericInput)) {
    return false;
  }
  const str = String(value);
  const proto = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
  if (proto && proto.set) {
    proto.set.call(lastNumericInput, str);
  } else {
    lastNumericInput.value = str;
  }
  lastNumericInput.dispatchEvent(new Event('input', { bubbles: true }));
  lastNumericInput.dispatchEvent(new Event('change', { bubbles: true }));
  lastNumericInput.focus();
  return true;
}
