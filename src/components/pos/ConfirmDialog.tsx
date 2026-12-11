import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Dialog konfirmasi ramah pemula untuk mencegah salah pencet pada aksi destruktif
 * (seperti Hapus Item, Void/Batalkan Pesanan, atau Tutup Shift).
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  description,
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Tidak, Kembali',
  variant = 'danger',
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#3E2723]/65 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-md w-full p-6 shadow-2xl animate-pop-in">
        <div className="flex items-start gap-4">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
              variant === 'danger'
                ? 'bg-[#FFEBEE] text-[#E53935]'
                : 'bg-[#FEF3C7] text-[#D97706]'
            }`}
          >
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="flex-1">
            <h3
              id="confirm-dialog-title"
              className="font-display text-lg font-bold text-[#3E2723]"
            >
              {title}
            </h3>
            <p className="mt-1.5 text-sm text-[#6D4C41] leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[46px] px-5 rounded-xl border border-[#D7C0A5] bg-[#F5E6D3]/60 hover:bg-[#F5E6D3] text-[#3E2723] font-bold text-sm transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[46px] px-5 rounded-xl font-bold text-sm text-white transition-colors cursor-pointer shadow-sm ${
              variant === 'danger'
                ? 'bg-[#E53935] hover:bg-[#C62828]'
                : 'bg-[#D97706] hover:bg-[#B45309]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
