import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCcw, Sparkles, X } from 'lucide-react';
import { usePosStore } from '../../store/usePosStore';

interface TourStep {
  selector: string;
  title: string;
  description: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    selector: '[data-tour="menu-area"]',
    title: 'Langkah 1: Pilih Menu Pesanan',
    description:
      'Ketuk kategori di atas (Coffee, Non-Coffee, Snack, Dessert) lalu ketuk menu yang dipesan pelanggan. Minuman akan menampilkan pilihan ukuran & suhu.',
  },
  {
    selector: '[data-tour="order-type"]',
    title: 'Langkah 2: Pilih Dine In atau Takeaway',
    description:
      'Pilih Dine In dan ketuk nomor meja, atau pilih Takeaway dan ketik nama pelanggan supaya pesanan tidak tertukar.',
  },
  {
    selector: '[data-tour="cart-panel"]',
    title: 'Langkah 3: Cek Keranjang & Catatan',
    description:
      'Di sebelah kanan ini kamu bisa ubah jumlah (+ / -), tambah catatan seperti "less sugar", tunda pesanan (Hold), atau batalkan (Void).',
  },
  {
    selector: '[data-tour="pay-button"]',
    title: 'Langkah 4: Tekan Tombol BAYAR',
    description:
      'Jika pesanan sudah benar, tekan tombol hijau besar BAYAR. Pilih Cash (kembalian otomatis), QRIS, atau Debit.',
  },
  {
    selector: '[data-tour="help-button"]',
    title: 'Langkah 5: Jangan Takut Salah!',
    description:
      'Kapan saja kamu bingung atau ingin latihan tanpa mengubah data asli toko, tekan Mode Latihan atau Butuh Bantuan? di pojok kanan atas.',
  },
];

/**
 * Tur Onboarding Interaktif saat pertama kali membuka aplikasi.
 * Menyorot elemen asli di layar dengan langkah-langkah sederhana + tombol Lewati & Ulangi.
 */
export const OnboardingTour: React.FC = () => {
  const showOnboarding = usePosStore((s) => s.showOnboarding);
  const stepIndex = usePosStore((s) => s.onboardingStep);
  const nextStep = usePosStore((s) => s.nextOnboardingStep);
  const prevStep = usePosStore((s) => s.prevOnboardingStep);
  const skipOnboarding = usePosStore((s) => s.skipOnboarding);
  const startOnboarding = usePosStore((s) => s.startOnboarding);

  const [highlightRect, setHighlightRect] = useState<DOMRect | null>(null);

  const currentStep = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];

  useEffect(() => {
    if (!showOnboarding) {
      setHighlightRect(null);
      return;
    }

    const updateRect = () => {
      const el = document.querySelector(currentStep.selector);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setHighlightRect(rect);
          return;
        }
      }
      setHighlightRect(null);
    };

    updateRect();
    window.addEventListener('resize', updateRect);
    return () => window.removeEventListener('resize', updateRect);
  }, [showOnboarding, currentStep.selector, stepIndex]);

  if (!showOnboarding) return null;

  // Hitung posisi kartu panduan agar tidak menutupi elemen yang disorot
  const cardTop =
    highlightRect && highlightRect.top > 300
      ? Math.max(20, highlightRect.top - 220)
      : highlightRect
        ? Math.min(window.innerHeight - 280, highlightRect.bottom + 14)
        : Math.max(80, Math.round((window.innerHeight - 280) / 2));

  const cardLeft = highlightRect
    ? Math.min(
        Math.max(20, highlightRect.left),
        Math.max(20, window.innerWidth - 420)
      )
    : Math.max(
        20,
        Math.round((window.innerWidth - Math.min(window.innerWidth - 40, 448)) / 2)
      );

  return (
    <div
      className="fixed inset-0 z-50 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-step-title"
    >
      {/* Lapisan gelap dengan area highlight */}
      <div className="absolute inset-0 bg-[#3E2723]/55" />

      {highlightRect && (
        <div
          aria-hidden="true"
          className="fixed rounded-2xl border-4 border-[#A3B18A] shadow-[0_0_0_9999px_rgba(62,39,35,0.45)] pointer-events-none transition-all duration-200"
          style={{
            top: Math.max(4, highlightRect.top - 4),
            left: Math.max(4, highlightRect.left - 4),
            width: highlightRect.width + 8,
            height: highlightRect.height + 8,
          }}
        />
      )}

      {/* Kartu Penjelasan Langkah */}
      <div
        className="fixed z-10 w-[calc(100vw-40px)] max-w-md bg-[#FFFBF5] border-2 border-[#6F4E37] rounded-2xl p-5 shadow-2xl animate-pop-in"
        style={{
          top: cardTop,
          left: cardLeft,
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6F4E37]">
            <Sparkles className="w-4 h-4 text-[#A3B18A]" />
            <span>
              Tur Kasir Pemula · {stepIndex + 1} dari {TOUR_STEPS.length}
            </span>
          </div>

          <button
            type="button"
            onClick={skipOnboarding}
            aria-label="Lewati Tur"
            className="p-1.5 rounded-lg text-[#6D4C41] hover:bg-[#F5E6D3] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <h3
          id="onboarding-step-title"
          className="font-display font-bold text-lg text-[#3E2723] mt-1.5"
        >
          {currentStep.title}
        </h3>
        <p className="text-sm text-[#5D4037] mt-1.5 leading-relaxed">
          {currentStep.description}
        </p>

        {/* Tombol Navigasi Tur */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={skipOnboarding}
              className="min-h-[42px] px-3.5 rounded-xl border border-[#D7C0A5] bg-white hover:bg-[#F5E6D3] text-[#6D4C41] font-bold text-xs cursor-pointer"
            >
              Lewati
            </button>
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={startOnboarding}
                className="min-h-[42px] px-3 rounded-xl border border-[#D7C0A5] bg-white hover:bg-[#F5E6D3] text-[#6F4E37] font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Ulangi</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={prevStep}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#F5E6D3] hover:bg-[#E8D2B5] text-[#3E2723] font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali</span>
              </button>
            )}
            <button
              type="button"
              onClick={nextStep}
              className="min-h-[42px] px-4 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>
                {stepIndex === TOUR_STEPS.length - 1 ? 'Mulai Kasir!' : 'Lanjut'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
