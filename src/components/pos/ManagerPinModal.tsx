import React, { useState } from 'react';
import { Loader2, ShieldAlert, X } from 'lucide-react';
import { usePosStore } from '../../store/usePosStore';
import { verifyManagerPin } from '../../utils/authClient';

interface ManagerPinModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  actionName: string;
  recordId?: string;
  requireReason?: boolean;
  reasonPlaceholder?: string;
  onClose: () => void;
  onAuthorized: (result: { authorizedBy: string; reason: string }) => void;
}

/**
 * Modal Otorisasi PIN Manajer / Owner untuk aksi sensitif:
 * Void transaksi selesai, Refund/Retur, Koreksi Stok, dan Jurnal Penyesuaian.
 */
export const ManagerPinModal: React.FC<ManagerPinModalProps> = ({
  isOpen,
  title,
  description,
  actionName,
  recordId,
  requireReason = true,
  reasonPlaceholder = 'Contoh: Pelanggan salah pesan / retur barang rusak',
  onClose,
  onAuthorized,
}) => {
  const authToken = usePosStore((s) => s.authToken);
  const [pin, setPin] = useState('');
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!pin.trim()) {
      setErrorMsg('Masukkan PIN atau password Owner/Manajer terlebih dahulu.');
      return;
    }
    if (requireReason && !reason.trim()) {
      setErrorMsg('Alasan wajib diisi untuk pencatatan Audit Trail.');
      return;
    }
    if (!authToken) {
      setErrorMsg('Sesi login tidak ditemukan.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await verifyManagerPin(authToken, {
        pin: pin.trim(),
        action: actionName,
        recordId,
        reason: reason.trim(),
      });
      const cleanReason = reason.trim();
      setPin('');
      setReason('');
      onAuthorized({
        authorizedBy: res.authorizedBy,
        reason: cleanReason,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Verifikasi PIN gagal.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#3E2723]/70 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manager-pin-title"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-md w-full overflow-hidden shadow-2xl animate-pop-in"
      >
        <div className="px-5 py-4 bg-[#F5E6D3]/80 border-b border-[#E5D1B8] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#D97706] text-white flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="manager-pin-title"
                className="font-display font-bold text-base text-[#3E2723]"
              >
                {title}
              </h3>
              <p className="text-xs text-[#6D4C41]">Otorisasi Manajer / Owner</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal otorisasi"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white border border-[#E5D1B8] text-[#6F4E37] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-[#5D4037] leading-relaxed">{description}</p>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#FFEBEE] border border-[#E53935]/40 text-xs font-bold text-[#B71C1C]"
            >
              {errorMsg}
            </div>
          )}

          {requireReason && (
            <div>
              <label
                htmlFor="mgr-reason-input"
                className="block text-xs font-bold text-[#3E2723] mb-1"
              >
                Alasan Wajib (Tercatat di Audit Log) *
              </label>
              <input
                id="mgr-reason-input"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={reasonPlaceholder}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D7C0A5] text-sm text-[#3E2723]"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="mgr-pin-input"
              className="block text-xs font-bold text-[#3E2723] mb-1"
            >
              PIN Keamanan / Password Manajer atau Owner *
            </label>
            <input
              id="mgr-pin-input"
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Masukkan PIN 4-8 digit..."
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-white border-2 border-[#D7C0A5] text-base font-mono-num font-bold text-[#3E2723] tracking-widest"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 bg-[#F5E6D3]/60 border-t border-[#E5D1B8] flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-[#D7C0A5] bg-white text-sm font-bold text-[#3E2723] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] px-5 rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white font-display font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Setujui Aksi</span>
          </button>
        </div>
      </form>
    </div>
  );
};
