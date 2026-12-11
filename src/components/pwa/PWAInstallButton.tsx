import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

/**
 * Tombol Install PWA ke Home Screen HP Android & iOS.
 * Otomatis tersembunyi bila aplikasi sudah dijalankan dalam mode standalone/fullscreen.
 */
export const PWAInstallButton: React.FC = () => {
  const { isInstalled, isIOS, canPromptNative, promptInstall } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled) return null;
  if (!canPromptNative && !isIOS) return null;

  const handleClick = async () => {
    if (canPromptNative) {
      await promptInstall();
    } else if (isIOS) {
      setShowIosGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Pasang Kasir UMKM Pro ke layar utama HP"
        className="min-h-[40px] lg:min-h-[44px] px-2.5 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white flex items-center gap-1.5 text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden xl:inline">Install Aplikasi</span>
        <span className="xl:hidden">Install</span>
      </button>

      {showIosGuide && (
        <div
          className="fixed inset-0 z-50 bg-[#3E2723]/65 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-pwa-guide-title"
        >
          <div className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4 animate-pop-in">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#6F4E37] text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="ios-pwa-guide-title"
                    className="font-display font-bold text-base text-[#3E2723]"
                  >
                    Pasang di iPhone / iPad
                  </h3>
                  <p className="text-xs text-[#6D4C41]">
                    Simpan ke Home Screen Safari
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                aria-label="Tutup panduan iOS"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white border border-[#E5D1B8] text-[#6F4E37] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-2.5 text-xs sm:text-sm text-[#3E2723] bg-[#FBF1E4] border border-[#E5D1B8] rounded-xl p-3.5 list-decimal list-inside">
              <li>
                Ketuk ikon{' '}
                <span className="inline-flex items-center gap-1 font-bold text-[#6F4E37]">
                  <Share className="w-3.5 h-3.5 inline" /> Share
                </span>{' '}
                di bilah bawah/atas Safari.
              </li>
              <li>
                Geser ke bawah lalu pilih{' '}
                <strong>Add to Home Screen (Tambah ke Layar Utama)</strong>.
              </li>
              <li>
                Ketuk <strong>Add / Tambah</strong> di pojok kanan atas.
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#6F4E37] text-white font-bold text-sm cursor-pointer"
            >
              Saya Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};
