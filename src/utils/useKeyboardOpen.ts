import { useEffect, useState } from 'react';

/**
 * Detects whether the mobile soft keyboard is currently open by comparing
 * visualViewport height against the baseline full layout height.
 * Returns false on desktop browsers or when keyboard is closed.
 */
export function useKeyboardOpen(): boolean {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const vv = window.visualViewport;
    let baselineHeight = Math.max(window.innerHeight, vv ? vv.height : 0);

    const evaluate = () => {
      // On desktop screens (>= 1024px) we don't treat window resizes as soft keyboards
      if (window.innerWidth >= 1024) {
        setIsOpen(false);
        return;
      }

      const active = document.activeElement;
      const isTextFocused =
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        (active instanceof HTMLElement && active.isContentEditable);

      if (vv) {
        const curH = vv.height;
        if (!isTextFocused && curH > baselineHeight) {
          baselineHeight = curH;
        }
        const heightDelta = baselineHeight - curH;
        if (heightDelta > 130 && isTextFocused) {
          setIsOpen(true);
          return;
        }
        if (heightDelta > 180) {
          setIsOpen(true);
          return;
        }
        setIsOpen(false);
      } else {
        setIsOpen(isTextFocused && window.innerHeight < baselineHeight - 130);
      }
    };

    const onFocusIn = () => {
      window.setTimeout(evaluate, 80);
      window.setTimeout(evaluate, 280);
    };

    const onFocusOut = () => {
      window.setTimeout(evaluate, 120);
    };

    const onResize = () => {
      if (!vv) {
        const active = document.activeElement;
        const isText =
          active instanceof HTMLInputElement ||
          active instanceof HTMLTextAreaElement;
        if (!isText && window.innerHeight > baselineHeight) {
          baselineHeight = window.innerHeight;
        }
      }
      evaluate();
    };

    vv?.addEventListener('resize', evaluate);
    vv?.addEventListener('scroll', evaluate);
    window.addEventListener('resize', onResize);
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);

    return () => {
      vv?.removeEventListener('resize', evaluate);
      vv?.removeEventListener('scroll', evaluate);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  return isOpen;
}
