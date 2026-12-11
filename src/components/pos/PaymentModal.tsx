import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Copy,
  CreditCard,
  Landmark,
  Loader2,
  Lock,
  Plus,
  QrCode,
  Split,
  Ticket,
  Timer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { usePosStore } from '../../store/usePosStore';
import { Order, PaymentMethod, PaymentSplit } from '../../types/pos';
import {
  calculateCartSummary,
  calculateChange,
  formatRupiah,
  generateOrderNumber,
  generateQrisPayload,
  isOwnerRole,
  validatePaymentAllocation,
} from '../../utils/posLogic';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPaymentSuccess: (order: Order) => void;
}

type QrisStage = 'pending' | 'checking' | 'paid' | 'expired';

/**
 * Modal Pembayaran Multi-Metode (CASH, QRIS, KARTU/DEBIT, TRANSFER, VOUCHER, dan SPLIT BILL).
 * Validasi ketat menolak transaksi apabila total uang bayar < total tagihan.
 */
export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  onPaymentSuccess,
}) => {
  const isTrainingMode = usePosStore((s) => s.isTrainingMode);
  const cart = usePosStore((s) =>
    s.isTrainingMode ? s.trainingDraftCart : s.draftCart
  );
  const orderSequence = usePosStore((s) =>
    s.isTrainingMode ? s.trainingOrderSequence : s.orderSequence
  );
  const currentUser = usePosStore((s) => s.currentUser);
  const storeSettings = usePosStore((s) => s.storeSettings);
  const completePayment = usePosStore((s) => s.completePayment);
  const setShowStoreSettingsModal = usePosStore(
    (s) => s.setShowStoreSettingsModal
  );
  const pushToast = usePosStore((s) => s.pushToast);

  const isOwner = isOwnerRole(currentUser?.role);
  const bankAccounts = storeSettings.bankAccounts ?? [];

  const {
    subtotal,
    discountAmount,
    serviceChargeAmount,
    taxAmount,
    total,
    itemCount,
  } = calculateCartSummary(cart.items, cart.discount, storeSettings);
  const previewOrderNumber = generateOrderNumber(orderSequence);

  const [method, setMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [cashInput, setCashInput] = useState<string>(String(total));
  const [debitApprovalCode, setDebitApprovalCode] = useState('');
  const [voucherRef, setVoucherRef] = useState('');
  const [splits, setSplits] = useState<PaymentSplit[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const [qrisStage, setQrisStage] = useState<QrisStage>('pending');
  const [secondsLeft, setSecondsLeft] = useState(300);

  useEffect(() => {
    if (isOpen) {
      setMethod(PaymentMethod.CASH);
      setCashInput(String(total));
      setDebitApprovalCode('');
      setVoucherRef('');
      setSplits([
        { method: PaymentMethod.CASH, amount: Math.ceil(total / 2) },
        { method: PaymentMethod.QRIS, amount: Math.floor(total / 2) },
      ]);
      setIsProcessing(false);
      setQrisStage('pending');
      setSecondsLeft(300);
    }
  }, [isOpen, total]);

  useEffect(() => {
    if (!isOpen || method !== PaymentMethod.QRIS || qrisStage !== 'pending') {
      return;
    }
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setQrisStage('expired');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, method, qrisStage]);

  const numericCash = Number(cashInput.replace(/\D/g, '')) || 0;
  const changeResult = calculateChange(total, numericCash);
  const splitCheck = validatePaymentAllocation(total, splits);

  const qrisPayload = useMemo(
    () => generateQrisPayload(previewOrderNumber, total),
    [previewOrderNumber, total]
  );

  if (!isOpen) return null;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const quickCashOptions = [
    { label: 'Uang Pas', value: total },
    { label: 'Rp 20.000', value: 20000 },
    { label: 'Rp 50.000', value: 50000 },
    { label: 'Rp 100.000', value: 100000 },
    { label: 'Rp 200.000', value: 200000 },
  ];

  const handleConfirmNonQris = () => {
    if (method === PaymentMethod.CASH && !changeResult.isSufficient) {
      pushToast(
        'error',
        `Pembayaran ditolak: uang tunai masih kurang ${formatRupiah(changeResult.shortfall)}.`
      );
      return;
    }
    if (method === PaymentMethod.SPLIT && !splitCheck.valid) {
      pushToast(
        'error',
        splitCheck.error || 'Nominal Split Bill belum mencukupi total tagihan.'
      );
      return;
    }

    setIsProcessing(true);
    setTimeout(() => {
      const completed = completePayment({
        paymentMethod: method,
        cashReceived: method === PaymentMethod.CASH ? numericCash : undefined,
        paymentSplits: method === PaymentMethod.SPLIT ? splits : undefined,
      });
      setIsProcessing(false);
      if (completed) {
        onPaymentSuccess(completed);
      }
    }, 240);
  };

  const handleSimulateQrisSuccess = () => {
    setQrisStage('checking');
    setTimeout(() => {
      setQrisStage('paid');
      setTimeout(() => {
        const completed = completePayment({
          paymentMethod: PaymentMethod.QRIS,
        });
        if (completed) {
          onPaymentSuccess(completed);
        }
      }, 600);
    }, 600);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#3E2723]/65 flex items-center justify-center p-2.5 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-4xl w-full max-h-[94vh] flex flex-col overflow-hidden shadow-2xl animate-pop-in">
        <div className="shrink-0 px-4 sm:px-6 py-3 sm:py-3.5 bg-[#F5E6D3]/80 border-b border-[#E5D1B8] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#6F4E37] truncate">
              {cart.orderType} · {cart.customerLabel}
              {isTrainingMode ? ' · Mode Latihan' : ''}
            </div>
            <h2
              id="payment-modal-title"
              className="font-display text-base sm:text-xl font-bold text-[#3E2723]"
            >
              Pembayaran #{previewOrderNumber}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela pembayaran"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-[#E5D1B8] text-[#6F4E37] hover:bg-[#F5E6D3] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto warm-scroll grid grid-cols-1 md:grid-cols-12 gap-0">
          <div className="md:col-span-7 p-3.5 sm:p-5 space-y-3.5 sm:space-y-4 border-b md:border-b-0 md:border-r border-[#E5D1B8]">
            <div>
              <p className="text-xs sm:text-sm font-bold text-[#3E2723] mb-2">
                1. Pilih Metode Pembayaran
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {[
                  {
                    id: PaymentMethod.CASH,
                    label: 'TUNAI',
                    icon: <Banknote className="w-5 h-5" />,
                  },
                  {
                    id: PaymentMethod.QRIS,
                    label: 'QRIS',
                    icon: <QrCode className="w-5 h-5" />,
                  },
                  {
                    id: PaymentMethod.DEBIT,
                    label: 'KARTU',
                    icon: <CreditCard className="w-5 h-5" />,
                  },
                  {
                    id: PaymentMethod.TRANSFER,
                    label: 'TRANSFER',
                    icon: <Landmark className="w-5 h-5" />,
                  },
                  {
                    id: PaymentMethod.VOUCHER,
                    label: 'VOUCHER',
                    icon: <Ticket className="w-5 h-5" />,
                  },
                  {
                    id: PaymentMethod.SPLIT,
                    label: 'SPLIT BILL',
                    icon: <Split className="w-5 h-5" />,
                  },
                ].map((m) => {
                  const active = method === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMethod(m.id)}
                      className={`min-h-[54px] px-1 py-2 rounded-xl border-2 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                        active
                          ? 'bg-[#6F4E37] border-[#6F4E37] text-white shadow-sm'
                          : 'bg-white border-[#E5D1B8] text-[#3E2723] hover:border-[#6F4E37]'
                      }`}
                    >
                      {m.icon}
                      <span className="font-display font-bold text-[10px] sm:text-[11px] leading-tight text-center">
                        {m.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {method === PaymentMethod.CASH && (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="cash-received-input"
                    className="block text-xs sm:text-sm font-bold text-[#3E2723] mb-1.5"
                  >
                    2. Uang Tunai Diterima
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-display font-bold text-base sm:text-lg text-[#6F4E37]">
                      Rp
                    </span>
                    <input
                      id="cash-received-input"
                      type="text"
                      inputMode="numeric"
                      value={numericCash.toLocaleString('id-ID')}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, '');
                        setCashInput(raw);
                      }}
                      className="w-full min-h-[52px] pl-11 pr-4 rounded-xl bg-white border-2 border-[#D7C0A5] font-display font-extrabold text-xl sm:text-2xl text-[#3E2723] font-mono-num focus:outline-none focus:border-[#6F4E37]"
                    />
                  </div>
                </div>

                {/* Tombol Nominal Cepat + Keypad Sentuh Besar */}
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {quickCashOptions.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setCashInput(String(opt.value))}
                        className={`min-h-[42px] px-3 rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                          numericCash === opt.value
                            ? 'bg-[#A3B18A] border-[#6E8254] text-[#1E2A16]'
                            : 'bg-[#F5E6D3]/70 border-[#D7C0A5] text-[#3E2723] hover:bg-[#F5E6D3]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {/* Pad Numerik Besar Ramah Sentuh HP/Tablet */}
                  <div className="grid grid-cols-4 gap-1.5 pt-1">
                    {['1', '2', '3', 'C', '4', '5', '6', '⌫', '7', '8', '9', '000'].map(
                      (k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => {
                            if (k === 'C') setCashInput('0');
                            else if (k === '⌫')
                              setCashInput((prev) => prev.slice(0, -1) || '0');
                            else
                              setCashInput((prev) =>
                                prev === '0' ? k : `${prev}${k}`.slice(0, 9)
                              );
                          }}
                          className="min-h-[46px] rounded-xl bg-white border border-[#D7C0A5] hover:bg-[#F5E6D3] font-display font-extrabold text-base text-[#3E2723] font-mono-num cursor-pointer"
                        >
                          {k}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setCashInput((prev) =>
                          prev === '0' ? '0' : `${prev}0`.slice(0, 9)
                        )
                      }
                      className="col-span-4 min-h-[44px] rounded-xl bg-white border border-[#D7C0A5] hover:bg-[#F5E6D3] font-display font-extrabold text-base text-[#3E2723] font-mono-num cursor-pointer"
                    >
                      0
                    </button>
                  </div>
                </div>

                <div
                  className={`p-3 sm:p-4 rounded-xl border-2 flex items-center justify-between gap-3 ${
                    changeResult.isSufficient
                      ? 'bg-[#E8F5E9] border-[#4CAF50]/50 text-[#1B5E20]'
                      : 'bg-[#FFEBEE] border-[#E53935]/50 text-[#B71C1C]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold">
                      {changeResult.isSufficient
                        ? 'Uang Kembalian'
                        : 'Uang Kurang (Transaksi Ditolak)'}
                    </div>
                    <div className="text-[11px] opacity-85 mt-0.5 leading-snug">
                      {changeResult.isSufficient
                        ? 'Kalkulasi kembalian real-time'
                        : 'Nominal bayar wajib >= total tagihan'}
                    </div>
                  </div>
                  <div className="font-display font-extrabold text-xl sm:text-2xl font-mono-num whitespace-nowrap shrink-0">
                    {changeResult.isSufficient
                      ? formatRupiah(changeResult.change)
                      : formatRupiah(changeResult.shortfall)}
                  </div>
                </div>
              </div>
            )}

            {method === PaymentMethod.QRIS && (
              <div className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-[#E5D1B8] flex flex-col items-center text-center space-y-2.5">
                <div className="w-full flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="text-[#6F4E37]">
                    {storeSettings.qrisImageUrl
                      ? `QRIS ${storeSettings.storeName}`
                      : 'QRIS (Belum Upload Foto QRIS)'}
                  </span>
                  {!storeSettings.qrisImageUrl && (
                    <span
                      className={`inline-flex items-center gap-1 font-mono-num whitespace-nowrap ${
                        secondsLeft < 60 ? 'text-[#E53935]' : 'text-[#6D4C41]'
                      }`}
                    >
                      <Timer className="w-4 h-4" />
                      {formatTimer(secondsLeft)}
                    </span>
                  )}
                </div>

                {qrisStage === 'paid' ? (
                  <div className="py-6 flex flex-col items-center gap-2 text-[#2E7D32] animate-pop-in">
                    <CheckCircle2 className="w-14 h-14 text-[#4CAF50]" />
                    <div className="font-display font-bold text-lg">
                      Pembayaran QRIS Berhasil!
                    </div>
                    <p className="text-xs text-[#6D4C41]">
                      Menyiapkan struk & sinkronisasi stok...
                    </p>
                  </div>
                ) : !storeSettings.qrisImageUrl && qrisStage === 'expired' ? (
                  <div className="py-5 space-y-3">
                    <p className="font-bold text-sm text-[#E53935]">
                      Waktu kode QRIS habis (5 menit).
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSecondsLeft(300);
                        setQrisStage('pending');
                      }}
                      className="min-h-[44px] px-5 rounded-xl bg-[#6F4E37] text-white font-bold text-sm cursor-pointer"
                    >
                      Buat Kode QRIS Baru
                    </button>
                  </div>
                ) : (
                  <>
                    {storeSettings.qrisImageUrl ? (
                      <div className="p-2 bg-white rounded-xl border-2 border-[#E5D1B8] shadow-xs">
                        <img
                          src={storeSettings.qrisImageUrl}
                          alt={`Foto QRIS ${storeSettings.storeName}`}
                          className="max-h-60 max-w-[230px] object-contain rounded-lg"
                        />
                      </div>
                    ) : (
                      <div className="p-2.5 bg-white rounded-xl border border-[#E5D1B8] shadow-xs">
                        <QRCodeSVG
                          value={qrisPayload}
                          size={156}
                          level="M"
                          bgColor="#FFFFFF"
                          fgColor="#3E2723"
                        />
                      </div>
                    )}

                    <div>
                      <div className="text-[11px] font-bold text-[#6D4C41]">
                        Total Pembayaran QRIS
                      </div>
                      <div className="font-display font-extrabold text-xl text-[#3E2723] font-mono-num">
                        {formatRupiah(total)}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        setShowStoreSettingsModal(true);
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#F5E6D3] hover:bg-[#E8D2B5] text-[#6F4E37] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {storeSettings.qrisImageUrl
                          ? 'Ganti Foto QRIS Toko'
                          : 'Upload Foto QRIS Saya'}
                      </span>
                    </button>

                    <div className="w-full pt-1">
                      <div className="text-xs font-bold text-[#D97706] mb-2 flex items-center justify-center gap-1.5">
                        {qrisStage === 'checking' ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Memverifikasi pembayaran masuk...</span>
                          </>
                        ) : (
                          <span>
                            Scan dengan GoPay, OVO, DANA, ShopeePay, atau m-Banking
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={qrisStage === 'checking'}
                        onClick={handleSimulateQrisSuccess}
                        className="w-full min-h-[48px] px-4 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] disabled:opacity-60 text-white font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <span>Konfirmasi Pembayaran QRIS Masuk</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {method === PaymentMethod.DEBIT && (
              <div className="p-4 sm:p-5 rounded-2xl bg-[#FBF1E4] border border-[#E5D1B8] space-y-3.5">
                <h4 className="font-display font-bold text-sm text-[#3E2723]">
                  Pembayaran Kartu Debit / Kredit (EDC)
                </h4>
                <p className="text-xs text-[#6D4C41] leading-relaxed">
                  Pastikan nominal di mesin EDC adalah{' '}
                  <strong className="text-[#3E2723] font-mono-num">
                    {formatRupiah(total)}
                  </strong>{' '}
                  dan status struk EDC bertuliskan <strong>APPROVED</strong>.
                </p>
                <div>
                  <label
                    htmlFor="debit-approval-code"
                    className="block text-xs font-bold text-[#3E2723] mb-1.5"
                  >
                    Nomor Approval EDC (Opsional)
                  </label>
                  <input
                    id="debit-approval-code"
                    type="text"
                    value={debitApprovalCode}
                    onChange={(e) => setDebitApprovalCode(e.target.value)}
                    placeholder="Contoh: 482910"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D7C0A5] text-sm font-mono-num text-[#3E2723]"
                  />
                </div>
              </div>
            )}

            {method === PaymentMethod.TRANSFER && (
              <div className="p-4 sm:p-5 rounded-2xl bg-[#FBF1E4] border border-[#E5D1B8] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-display font-bold text-sm text-[#3E2723]">
                    Transfer Bank / M-Banking ({storeSettings.storeName})
                  </h4>
                  {isOwner ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        setShowStoreSettingsModal(true);
                      }}
                      className="min-h-[34px] px-3 rounded-lg bg-white hover:bg-[#F5E6D3] border border-[#D7C0A5] text-xs font-bold text-[#6F4E37] cursor-pointer"
                    >
                      {bankAccounts.length > 0
                        ? 'Ubah Rekening (Owner)'
                        : 'Atur Rekening (Owner)'}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FEF3C7] text-[10px] font-bold text-[#92400E]">
                      <Lock className="w-3 h-3" />
                      <span>Edit Khusus Owner</span>
                    </span>
                  )}
                </div>

                {bankAccounts.length > 0 ? (
                  <div className="space-y-2">
                    {bankAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="p-3 rounded-xl bg-white border border-[#E5D1B8] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#3E2723]">
                            {acc.bankName}
                          </div>
                          {acc.accountHolder && (
                            <div className="text-[11px] text-[#6D4C41] truncate">
                              a.n. {acc.accountHolder}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold font-mono-num text-[#3E2723]">
                            {acc.accountNumber}
                          </span>
                          <button
                            type="button"
                            aria-label={`Salin nomor rekening ${acc.bankName}`}
                            onClick={() => {
                              navigator.clipboard
                                ?.writeText(acc.accountNumber)
                                .then(() =>
                                  pushToast(
                                    'success',
                                    `No. rekening ${acc.bankName} disalin.`
                                  )
                                )
                                .catch(() => {});
                            }}
                            className="min-h-[32px] min-w-[32px] rounded-lg bg-[#F5E6D3]/70 hover:bg-[#F5E6D3] text-[#6F4E37] flex items-center justify-center cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-white border border-dashed border-[#D7C0A5] text-xs text-[#6D4C41]">
                    {isOwner
                      ? 'Belum ada nomor rekening tersimpan. Klik "Atur Rekening (Owner)" di atas untuk menambahkan rekening bank usaha Anda.'
                      : 'Belum ada rekening bank terdaftar. Hubungi Owner untuk menambahkan rekening tujuan transfer.'}
                  </div>
                )}

                <p className="text-xs text-[#6D4C41] leading-relaxed">
                  Pastikan pelanggan telah mentransfer dana sebesar{' '}
                  <strong className="font-mono-num text-[#3E2723]">
                    {formatRupiah(total)}
                  </strong>{' '}
                  ke rekening resmi toko dan mutasi masuk sudah terverifikasi sebelum menekan tombol konfirmasi.
                </p>
              </div>
            )}

            {method === PaymentMethod.VOUCHER && (
              <div className="p-4 sm:p-5 rounded-2xl bg-[#FBF1E4] border border-[#E5D1B8] space-y-3">
                <h4 className="font-display font-bold text-sm text-[#3E2723]">
                  Pembayaran dengan Voucher / Kupon Penuh
                </h4>
                <input
                  type="text"
                  aria-label="Kode Voucher Pembayaran"
                  value={voucherRef}
                  onChange={(e) => setVoucherRef(e.target.value)}
                  placeholder="Masukkan kode voucher fisik/digital..."
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D7C0A5] text-sm font-mono-num font-bold text-[#3E2723]"
                />
                <p className="text-xs text-[#6D4C41]">
                  Melunasi total tagihan sebesar{' '}
                  <strong className="font-mono-num">{formatRupiah(total)}</strong>.
                </p>
              </div>
            )}

            {method === PaymentMethod.SPLIT && (
              <div className="p-4 rounded-2xl bg-[#FBF1E4] border border-[#E5D1B8] space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-display font-bold text-sm text-[#3E2723]">
                    Split Bill (Bayar Kombinasi)
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setSplits((prev) => [
                        ...prev,
                        { method: PaymentMethod.DEBIT, amount: 0 },
                      ])
                    }
                    className="min-h-[34px] px-3 rounded-lg bg-white border border-[#D7C0A5] text-xs font-bold text-[#6F4E37] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Metode</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {splits.map((sp, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <select
                        aria-label={`Metode Split #${idx + 1}`}
                        value={sp.method}
                        onChange={(e) =>
                          setSplits((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    method: e.target.value as PaymentSplit['method'],
                                  }
                                : row
                            )
                          )
                        }
                        className="min-h-[42px] px-2.5 rounded-xl bg-white border border-[#D7C0A5] text-xs font-bold text-[#3E2723]"
                      >
                        <option value={PaymentMethod.CASH}>CASH</option>
                        <option value={PaymentMethod.QRIS}>QRIS</option>
                        <option value={PaymentMethod.DEBIT}>KARTU</option>
                        <option value={PaymentMethod.TRANSFER}>TRANSFER</option>
                        <option value={PaymentMethod.VOUCHER}>VOUCHER</option>
                      </select>

                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label={`Nominal Split #${idx + 1}`}
                        value={sp.amount.toLocaleString('id-ID')}
                        onChange={(e) => {
                          const num = Number(e.target.value.replace(/\D/g, '')) || 0;
                          setSplits((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, amount: num } : row
                            )
                          );
                        }}
                        className="flex-1 min-w-0 min-h-[42px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm font-mono-num font-bold text-[#3E2723]"
                      />

                      {splits.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSplits((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Hapus baris split"
                          className="min-h-[40px] min-w-[40px] rounded-xl bg-[#FFEBEE] text-[#C62828] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div
                  className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
                    splitCheck.valid
                      ? 'bg-[#E8F5E9] border-[#4CAF50]/40 text-[#1B5E20]'
                      : 'bg-[#FFEBEE] border-[#E53935]/40 text-[#B71C1C]'
                  }`}
                >
                  <span>
                    {splitCheck.valid
                      ? splitCheck.change > 0
                        ? `Lunas (Kembalian ${formatRupiah(splitCheck.change)})`
                        : 'Nominal Split Pas Lunas!'
                      : `Kurang ${formatRupiah(splitCheck.shortfall)}`}
                  </span>
                  <span className="font-mono-num">
                    {formatRupiah(splitCheck.paidTotal)} / {formatRupiah(total)}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="md:col-span-5 p-3.5 sm:p-5 bg-[#FBF1E4]/50 flex flex-col justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-sm sm:text-base text-[#3E2723] pb-2.5 border-b border-[#E5D1B8]">
                Ringkasan Pesanan ({itemCount} item)
              </h3>
              <ul className="mt-2.5 space-y-2 max-h-[200px] md:max-h-[260px] overflow-y-auto warm-scroll pr-1">
                {cart.items.map((item) => (
                  <li
                    key={item.cartItemId}
                    className="flex items-start justify-between gap-2 text-xs sm:text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#3E2723]">
                        {item.quantity}x {item.name}
                      </div>
                      {(item.size || item.temp || item.notes) && (
                        <div className="text-[11px] sm:text-xs text-[#6D4C41]">
                          {[item.size, item.temp, item.notes]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </div>
                    <div className="font-bold text-[#3E2723] font-mono-num whitespace-nowrap shrink-0">
                      {formatRupiah(item.unitPrice * item.quantity)}
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-3 border-t border-[#E5D1B8] space-y-1 text-xs">
              <div className="flex items-center justify-between text-[#6D4C41]">
                <span>Subtotal</span>
                <span className="font-mono-num font-bold">
                  {formatRupiah(subtotal)}
                </span>
              </div>
              {discountAmount > 0 && (
                <div className="flex items-center justify-between text-[#2E7D32] font-bold">
                  <span>
                    Diskon{cart.discount?.label ? ` (${cart.discount.label})` : ''}
                  </span>
                  <span className="font-mono-num">
                    -{formatRupiah(discountAmount)}
                  </span>
                </div>
              )}
              {serviceChargeAmount > 0 && (
                <div className="flex items-center justify-between text-[#6D4C41]">
                  <span>Service ({storeSettings.serviceChargePercent}%)</span>
                  <span className="font-mono-num">
                    {formatRupiah(serviceChargeAmount)}
                  </span>
                </div>
              )}
              {taxAmount > 0 && (
                <div className="flex items-center justify-between text-[#6D4C41]">
                  <span>PPN ({storeSettings.taxRatePercent}%)</span>
                  <span className="font-mono-num">{formatRupiah(taxAmount)}</span>
                </div>
              )}
              <div className="hidden md:flex items-center justify-between pt-2 border-t border-[#E5D1B8]">
                <span className="font-bold text-sm text-[#6D4C41]">
                  Total Tagihan
                </span>
                <span className="font-display font-extrabold text-xl text-[#6F4E37] font-mono-num">
                  {formatRupiah(total)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="shrink-0 px-3.5 sm:px-6 py-3 bg-[#FFFBF5] border-t-2 border-[#E5D1B8] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center justify-between sm:block">
            <div className="text-xs font-bold text-[#6D4C41]">Total Bayar</div>
            <div className="font-display font-extrabold text-lg sm:text-2xl text-[#6F4E37] font-mono-num whitespace-nowrap">
              {formatRupiah(total)}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-4 rounded-xl border border-[#D7C0A5] bg-white hover:bg-[#F5E6D3] text-[#3E2723] font-bold text-xs sm:text-sm transition-colors cursor-pointer shrink-0"
            >
              Ubah
            </button>

            {method !== PaymentMethod.QRIS && (
              <button
                type="button"
                disabled={
                  isProcessing ||
                  (method === PaymentMethod.CASH && !changeResult.isSufficient) ||
                  (method === PaymentMethod.SPLIT && !splitCheck.valid)
                }
                onClick={handleConfirmNonQris}
                className="flex-1 sm:flex-none min-h-[48px] sm:min-h-[52px] px-5 sm:px-6 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] disabled:bg-[#BDBDBD] disabled:cursor-not-allowed text-white font-display font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span>Konfirmasi Pembayaran</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
