import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'حدث خطأ غير متوقع أثناء تحميل التطبيق',
    };
  }

  componentDidCatch(error: Error) {
    console.error('[AppErrorBoundary]', error);
  }

  handleReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // ignore cleanup failures
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        dir="rtl"
        className="min-h-[100svh] flex items-center justify-center p-5 bg-[#eef5ff] dark:bg-[#181c22] text-slate-900 dark:text-slate-100"
      >
        <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#222831] border border-red-300/60 dark:border-red-500/40 p-6 shadow-xl text-center space-y-3">
          <div className="text-lg font-extrabold text-red-600 dark:text-red-400">
            صار خطأ أثناء فتح الصفحة
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed break-words">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="w-full py-2.5 px-4 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-extrabold cursor-pointer"
          >
            إعادة تحميل التطبيق
          </button>
        </div>
      </div>
    );
  }
}
