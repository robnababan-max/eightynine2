import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { usePosStore } from '../store/usePosStore';

/**
 * Notifikasi Toast ramah pengguna dengan ikon dan pesan bahasa Indonesia sederhana.
 */
export const ToastFeedback: React.FC = () => {
  const toasts = usePosStore((s) => s.toasts);
  const dismissToast = usePosStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  const styles = {
    success: 'bg-[#E8F5E9] border-[#4CAF50] text-[#1B5E20]',
    error: 'bg-[#FFEBEE] border-[#E53935] text-[#B71C1C]',
    warning: 'bg-[#FFF8E1] border-[#F59E0B] text-[#78350F]',
    info: 'bg-[#FFFBF5] border-[#6F4E37] text-[#3E2723]',
  };

  const icons = {
    success: <CheckCircle2 className="w-5 h-5 text-[#4CAF50] shrink-0" />,
    error: <AlertCircle className="w-5 h-5 text-[#E53935] shrink-0" />,
    warning: <AlertCircle className="w-5 h-5 text-[#D97706] shrink-0" />,
    info: <Info className="w-5 h-5 text-[#6F4E37] shrink-0" />,
  };

  return (
    <div
      className="fixed top-2.5 sm:top-auto sm:bottom-4 left-3 right-3 sm:left-4 sm:right-auto z-[60] flex flex-col gap-2 sm:w-full max-w-sm pointer-events-none no-print"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl border-2 shadow-lg animate-pop-in ${styles[toast.type]}`}
        >
          {icons[toast.type]}
          <p className="text-sm font-bold flex-1 leading-snug">{toast.message}</p>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Tutup notifikasi"
            className="p-1.5 rounded-lg hover:bg-black/10 transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
