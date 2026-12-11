import React from 'react';
import {
  Banknote,
  Clock,
  Coffee,
  Compass,
  GraduationCap,
  PauseCircle,
  QrCode,
  X,
  XCircle,
} from 'lucide-react';
import { usePosStore } from '../../store/usePosStore';

interface QuickGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const GUIDE_CARDS = [
  {
    title: '1. Cara Order & Scan SKU',
    icon: <Coffee className="w-6 h-6 text-[#6F4E37]" />,
    bg: 'bg-[#F5E6D3]',
    steps: [
      'Cari produk berdasarkan nama atau ketik/scan kode SKU lalu tekan Enter untuk langsung masuk keranjang.',
      'Pilih member & promo aktif jika ada di panel keranjang sebelah kanan.',
      'Ketuk tombol hijau BAYAR di kanan bawah.',
    ],
  },
  {
    title: '2. Bayar Tunai & Split Bill',
    icon: <Banknote className="w-6 h-6 text-[#2E7D32]" />,
    bg: 'bg-[#E8F5E9]',
    steps: [
      'Pilih metode Tunai, QRIS, Kartu, Transfer, Voucher, atau Split Bill (gabungan metode).',
      'Sistem otomatis menolak pembayaran jika nominal uang kurang dari total tagihan.',
      'Setelah konfirmasi, cetak struk thermal 58mm atau kirim salinan via WhatsApp.',
    ],
  },
  {
    title: '3. QRIS Dinamis',
    icon: <QrCode className="w-6 h-6 text-[#6F4E37]" />,
    bg: 'bg-[#FBF1E4]',
    steps: [
      'Pilih metode QRIS, lalu tunjukkan kode QR ke pelanggan.',
      'Nominal terkunci otomatis sesuai total tagihan.',
      'Setelah pelanggan berhasil scan & bayar, tekan tombol Konfirmasi Sukses.',
    ],
  },
  {
    title: '4. Cara Hold Order (Tunda)',
    icon: <PauseCircle className="w-6 h-6 text-[#D97706]" />,
    bg: 'bg-[#FEF3C7]',
    steps: [
      'Jika pelanggan masih ingin menambah produk, klik Hold Order.',
      'Keranjang bersih agar kasir dapat langsung melayani antrean berikutnya.',
      'Untuk melanjutkan, buka menu Pesanan lalu klik Lanjutkan.',
    ],
  },
  {
    title: '5. Void / Refund Ber-PIN',
    icon: <XCircle className="w-6 h-6 text-[#E53935]" />,
    bg: 'bg-[#FFEBEE]',
    steps: [
      'Transaksi yang sudah dibayar hanya dapat di-Void atau di-Refund dengan PIN Manajer/Owner dan alasan jelas.',
      'Stok hasil Refund otomatis dikembalikan ke batch FIFO dan tercatat di Audit Trail.',
    ],
  },
  {
    title: '6. Buka / Tutup Shift & Laporan',
    icon: <Clock className="w-6 h-6 text-[#2F3E22]" />,
    bg: 'bg-[#E8EDE0]',
    steps: [
      'Buka tab Shift di awal kerja untuk mencatat modal awal laci kasir.',
      'Saat tutup shift, hitung uang fisik; sistem menghitung selisih secara otomatis.',
      'Menu Laporan Keuangan dilindungi PIN khusus Manajer/Owner.',
    ],
  },
];

/**
 * Modal "Panduan Cepat" Kasir UMKM Pro.
 */
export const QuickGuideModal: React.FC<QuickGuideModalProps> = ({
  isOpen,
  onClose,
}) => {
  const startOnboarding = usePosStore((s) => s.startOnboarding);
  const toggleTrainingMode = usePosStore((s) => s.toggleTrainingMode);
  const isTrainingMode = usePosStore((s) => s.isTrainingMode);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#3E2723]/65 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-guide-title"
    >
      <div className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-pop-in">
        {/* Header */}
        <div className="shrink-0 px-6 py-4 bg-[#F5E6D3]/80 border-b border-[#E5D1B8] flex items-center justify-between gap-4">
          <div>
            <h2
              id="quick-guide-title"
              className="font-display text-xl font-bold text-[#3E2723]"
            >
              Panduan Cepat Kasir UMKM Pro
            </h2>
            <p className="text-xs sm:text-sm text-[#6D4C41]">
              Pelajari alur kasir, stok FIFO, promo, hingga keamanan laporan dalam 1 menit.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Panduan Cepat"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-[#E5D1B8] text-[#6F4E37] hover:bg-[#F5E6D3] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 6 Kartu Panduan Visual */}
        <div className="flex-1 overflow-y-auto warm-scroll p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {GUIDE_CARDS.map((card) => (
              <div
                key={card.title}
                className="bg-white border border-[#E5D1B8] rounded-2xl p-4 space-y-3 shadow-xs"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-11 h-11 rounded-xl ${card.bg} flex items-center justify-center shrink-0`}
                  >
                    {card.icon}
                  </div>
                  <h3 className="font-display font-bold text-base text-[#3E2723]">
                    {card.title}
                  </h3>
                </div>

                <ol className="space-y-1.5 text-xs sm:text-sm text-[#5D4037] list-decimal list-inside leading-relaxed">
                  {card.steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </div>

        {/* Footer Aksi Bantuan */}
        <div className="shrink-0 px-6 py-4 bg-[#F5E6D3]/60 border-t border-[#E5D1B8] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                startOnboarding();
              }}
              className="min-h-[46px] px-4 rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              <span>Ulangi Tur Interaktif</span>
            </button>

            <button
              type="button"
              onClick={() => {
                toggleTrainingMode();
                onClose();
              }}
              className="min-h-[46px] px-4 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#D97706] text-[#92400E] font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <GraduationCap className="w-4 h-4" />
              <span>
                {isTrainingMode ? 'Matikan Mode Latihan' : 'Coba Mode Latihan'}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-6 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-bold text-sm cursor-pointer"
          >
            Saya Mengerti, Lanjut Kerja
          </button>
        </div>
      </div>
    </div>
  );
};
