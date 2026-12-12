import React, { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  DoorOpen,
  Lock,
  Printer,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { usePosStore } from '../../store/usePosStore';
import { ShiftRecord } from '../../types/pos';
import {
  calculateShiftSummary,
  calculateShiftVariance,
  formatRupiah,
} from '../../utils/posLogic';
import { ConfirmDialog } from '../pos/ConfirmDialog';

/**
 * Halaman Manajemen Shift Kasir:
 * - Buka Shift dengan modal awal laci kasir
 * - Pantau ringkasan penjualan kasir selama shift berjalan
 * - Tutup Shift dengan hitung uang fisik vs sistem + tampilkan selisih + cetak laporan shift
 * - Riwayat Shift per kasir
 */
export const ShiftView: React.FC = () => {
  const activeShift = usePosStore((s) =>
    s.isTrainingMode ? s.trainingActiveShift : s.activeShift
  );
  const shiftHistory = usePosStore((s) =>
    s.isTrainingMode ? s.trainingShiftHistory : s.shiftHistory
  );
  const orders = usePosStore((s) =>
    s.isTrainingMode ? s.trainingOrders : s.orders
  );
  const cashEntries = usePosStore((s) =>
    s.isTrainingMode ? s.trainingCashEntries : s.cashEntries
  );
  const currentUser = usePosStore((s) => s.currentUser);
  const openShift = usePosStore((s) => s.openShift);
  const addCashDrawerEntry = usePosStore((s) => s.addCashDrawerEntry);
  const closeShift = usePosStore((s) => s.closeShift);
  const pushToast = usePosStore((s) => s.pushToast);

  // Form Buka Shift
  // --- PERBAIKAN: Tambahan currentUser?.username ---
  const [cashierNameInput, setCashierNameInput] = useState(
    currentUser?.displayName || currentUser?.username || ''
  );
  // ------------------------------------------------
  const [openingCashInput, setOpeningCashInput] = useState('0');

  // Form Kas Masuk / Keluar Laci
  const [cashType, setCashType] = useState<'OUT' | 'IN'>('OUT');
  const [cashEntryAmount, setCashEntryAmount] = useState('');
  const [cashEntryNote, setCashEntryNote] = useState('');

  // Form Tutup Shift
  const [actualCashInput, setActualCashInput] = useState('');
  const [shiftNotes, setShiftNotes] = useState('');
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [lastClosedShift, setLastClosedShift] = useState<ShiftRecord | null>(
    null
  );

  const liveSummary = useMemo(() => {
    if (!activeShift) return null;
    return calculateShiftSummary(activeShift, orders, cashEntries);
  }, [activeShift, orders, cashEntries]);

  const activeCashEntries = useMemo(() => {
    if (!activeShift) return [];
    return cashEntries.filter((e) => e.shiftId === activeShift.id);
  }, [activeShift, cashEntries]);

  const numericOpening = Number(openingCashInput.replace(/\D/g, '')) || 0;
  const numericActual = Number(actualCashInput.replace(/\D/g, '')) || 0;
  const liveVariance = liveSummary
    ? calculateShiftVariance(liveSummary.expectedCash, numericActual)
    : 0;

  const handleOpenShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cashierNameInput.trim()) {
      pushToast('error', 'Isi nama kasir dulu sebelum membuka shift ya 😊');
      return;
    }
    openShift(cashierNameInput, numericOpening);
    setLastClosedShift(null);
  };

  const handleRequestCloseShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (actualCashInput.trim() === '') {
      pushToast(
        'error',
        'Masukkan jumlah uang fisik di laci kasir terlebih dahulu ya!'
      );
      return;
    }
    setShowCloseConfirm(true);
  };

  const handleConfirmCloseShift = () => {
    const closed = closeShift(numericActual, shiftNotes);
    setShowCloseConfirm(false);
    setActualCashInput('');
    setShiftNotes('');
    if (closed) {
      setLastClosedShift(closed);
    }
  };

  return (
    <div className="h-full overflow-y-auto warm-scroll p-4 lg:p-6 pb-24 lg:pb-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#3E2723]">
              Manajemen Shift Kasir
            </h1>
            <p className="text-sm text-[#6D4C41] mt-0.5">
              Catat modal awal saat mulai bertugas dan hitung uang fisik laci saat pergantian shift.
            </p>
          </div>
          {lastClosedShift && (
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print min-h-[46px] px-5 rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Laporan Shift Terakhir</span>
            </button>
          )}
        </div>

        {/* Kartu Shift Baru Saja Ditutup (Siap Cetak) */}
        {lastClosedShift && (
          <div className="print-only-report bg-[#E8F5E9] border-2 border-[#4CAF50]/50 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-[#1B5E20]">
                <CheckCircle2 className="w-7 h-7 text-[#4CAF50]" />
                <div>
                  <h2 className="font-display font-bold text-lg">
                    Laporan Tutup Shift — {lastClosedShift.cashierName}
                  </h2>
                  <p className="text-xs font-semibold">
                    Ditutup pada{' '}
                    {lastClosedShift.closedAt &&
                      new Date(lastClosedShift.closedAt).toLocaleString('id-ID')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print min-h-[44px] px-4 rounded-xl bg-white border border-[#4CAF50] text-[#1B5E20] font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Laporan</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div className="bg-white rounded-xl p-3 border border-[#C8E6C9]">
                <div className="text-xs text-[#6D4C41] font-bold">Modal Awal</div>
                <div className="font-display font-bold text-base font-mono-num text-[#3E2723]">
                  {formatRupiah(lastClosedShift.openingCash)}
                </div>
              </div>
              <div className="bg-white rounded-xl p-3 border border-[#C8E6C9]">
                <div className="text-xs text-[#6D4C41] font-bold">
                  Seharusnya di Laci
                </div>
                <div className="font-display font-bold text-base font-mono-num text-[#3E2723]">
                  {formatRupiah(lastClosedShift.expectedCash)}
                </div>
              </div>
              <div className="bg-white rounded-xl p-3 border border-[#C8E6C9]">
                <div className="text-xs text-[#6D4C41] font-bold">
                  Uang Fisik Dihitung
                </div>
                <div className="font-display font-bold text-base font-mono-num text-[#3E2723]">
                  {formatRupiah(lastClosedShift.actualCash ?? 0)}
                </div>
              </div>
              <div className="bg-white rounded-xl p-3 border border-[#C8E6C9]">
                <div className="text-xs text-[#6D4C41] font-bold">Selisih</div>
                <div
                  className={`font-display font-extrabold text-base font-mono-num ${
                    (lastClosedShift.variance ?? 0) === 0
                      ? 'text-[#2E7D32]'
                      : 'text-[#C62828]'
                  }`}
                >
                  {formatRupiah(lastClosedShift.variance ?? 0)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Jika Belum Ada Shift Aktif -> Form Buka Shift */}
        {!activeShift ? (
          <form
            onSubmit={handleOpenShift}
            className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl p-6 max-w-xl space-y-5 shadow-xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[#6F4E37] text-white flex items-center justify-center">
                <DoorOpen className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display font-bold text-lg text-[#3E2723]">
                  Buka Shift Baru
                </h2>
                <p className="text-xs text-[#6D4C41]">
                  Masukkan nama kasir dan uang modal awal di laci sebelum melayani pelanggan.
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="open-shift-cashier"
                className="block text-sm font-bold text-[#3E2723] mb-1.5"
              >
                Nama Kasir Bertugas
              </label>
              <input
                id="open-shift-cashier"
                type="text"
                value={cashierNameInput}
                onChange={(e) => setCashierNameInput(e.target.value)}
                placeholder="Contoh: Rani (Kasir)"
                className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-[#D7C0A5] text-sm font-bold text-[#3E2723]"
              />
            </div>

            <div>
              <label
                htmlFor="open-shift-cash"
                className="block text-sm font-bold text-[#3E2723] mb-1.5"
              >
                Modal Awal Laci Kasir (Uang Kembalian)
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-[#6F4E37]">
                  Rp
                </span>
                <input
                  id="open-shift-cash"
                  type="text"
                  inputMode="numeric"
                  value={numericOpening.toLocaleString('id-ID')}
                  onChange={(e) =>
                    setOpeningCashInput(e.target.value.replace(/\D/g, ''))
                  }
                  className="w-full min-h-[50px] pl-12 pr-4 rounded-xl bg-white border border-[#D7C0A5] font-display font-bold text-lg font-mono-num text-[#3E2723]"
                />
              </div>
              <div className="flex flex-wrap gap-2 mt-2">
                {[200000, 300000, 500000].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setOpeningCashInput(String(val))}
                    className="min-h-[40px] px-3.5 rounded-lg bg-[#F5E6D3] hover:bg-[#E8D2B5] text-xs font-bold text-[#3E2723] cursor-pointer"
                  >
                    {formatRupiah(val)}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[52px] rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-display font-bold text-base flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              <UserCheck className="w-5 h-5" />
              <span>Buka Shift Sekarang</span>
            </button>
          </form>
        ) : (
          /* Shift Sedang Aktif: Ringkasan & Form Tutup Shift */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Kolom Kiri: Info Shift Berjalan */}
            <div className="lg:col-span-7 bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-4 border-b border-[#E5D1B8] pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-[#A3B18A]/35 text-[#2F3E22] flex items-center justify-center">
                    <Clock className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#2E7D32]">
                      Shift Sedang Berjalan
                    </div>
                    <h2 className="font-display font-bold text-lg text-[#3E2723]">
                      {activeShift.cashierName}
                    </h2>
                    <div className="text-xs text-[#6D4C41]">
                      Dibuka sejak{' '}
                      {new Date(activeShift.openedAt).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs font-bold text-[#6D4C41]">
                    Transaksi Shift Ini
                  </div>
                  <div className="font-display font-extrabold text-2xl text-[#6F4E37] font-mono-num">
                    {liveSummary?.totalTransactions ?? 0}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-[#FBF1E4] border border-[#E5D1B8]">
                  <div className="text-xs font-bold text-[#6D4C41]">
                    Modal Awal
                  </div>
                  <div className="font-display font-bold text-base text-[#3E2723] font-mono-num mt-1">
                    {formatRupiah(activeShift.openingCash)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FBF1E4] border border-[#E5D1B8]">
                  <div className="text-xs font-bold text-[#6D4C41]">
                    Penjualan Cash
                  </div>
                  <div className="font-display font-bold text-base text-[#3E2723] font-mono-num mt-1">
                    {formatRupiah(liveSummary?.totalCashSales ?? 0)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FBF1E4] border border-[#E5D1B8]">
                  <div className="text-xs font-bold text-[#6D4C41]">
                    Penjualan QRIS
                  </div>
                  <div className="font-display font-bold text-base text-[#3E2723] font-mono-num mt-1">
                    {formatRupiah(liveSummary?.totalQrisSales ?? 0)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FBF1E4] border border-[#E5D1B8]">
                  <div className="text-xs font-bold text-[#6D4C41]">
                    Penjualan Transfer
                  </div>
                  <div className="font-display font-bold text-base text-[#3E2723] font-mono-num mt-1">
                    {formatRupiah(liveSummary?.totalTransferSales ?? 0)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FBF1E4] border border-[#E5D1B8]">
                  <div className="text-xs font-bold text-[#6D4C41]">
                    Kas Masuk / Keluar
                  </div>
                  <div className="font-display font-bold text-xs sm:text-sm text-[#3E2723] font-mono-num mt-1">
                    +{formatRupiah(liveSummary?.totalCashIn ?? 0)} / -
                    {formatRupiah(liveSummary?.totalCashOut ?? 0)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#E8F5E9] border border-[#4CAF50]/40 col-span-2 sm:col-span-3">
                  <div className="text-xs font-bold text-[#1B5E20]">
                    Uang Tunai Seharusnya di Laci (Modal + Cash + Masuk - Keluar)
                  </div>
                  <div className="font-display font-extrabold text-xl text-[#1B5E20] font-mono-num mt-1">
                    {formatRupiah(liveSummary?.expectedCash ?? 0)}
                  </div>
                </div>
              </div>

              {/* Catat Kas Masuk / Kas Keluar Laci */}
              <div className="pt-4 border-t border-[#E5D1B8] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-sm text-[#3E2723]">
                    Catat Kas Masuk / Keluar Laci (Petty Cash)
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-4 grid grid-cols-2 gap-1 bg-[#F5E6D3]/60 p-1 rounded-xl border border-[#E5D1B8]">
                    <button
                      type="button"
                      onClick={() => setCashType('OUT')}
                      className={`min-h-[38px] px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer ${
                        cashType === 'OUT'
                          ? 'bg-[#E53935] text-white'
                          : 'text-[#5D4037]'
                      }`}
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" />
                      <span>Keluar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCashType('IN')}
                      className={`min-h-[38px] px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer ${
                        cashType === 'IN'
                          ? 'bg-[#4CAF50] text-white'
                          : 'text-[#5D4037]'
                      }`}
                    >
                      <ArrowDownCircle className="w-3.5 h-3.5" />
                      <span>Masuk</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Nominal kas laci"
                    value={cashEntryAmount}
                    onChange={(e) =>
                      setCashEntryAmount(e.target.value.replace(/\D/g, ''))
                    }
                    placeholder="Nominal (Rp)"
                    className="sm:col-span-3 min-h-[44px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-xs font-mono-num font-bold"
                  />
                  <input
                    type="text"
                    aria-label="Keterangan kas laci"
                    value={cashEntryNote}
                    onChange={(e) => setCashEntryNote(e.target.value)}
                    placeholder="Ket: Beli es batu / tambah receh"
                    className="sm:col-span-3 min-h-[44px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const amt = Number(cashEntryAmount) || 0;
                      const created = addCashDrawerEntry(
                        cashType,
                        amt,
                        cashEntryNote
                      );
                      if (created) {
                        setCashEntryAmount('');
                        setCashEntryNote('');
                      }
                    }}
                    className="sm:col-span-2 min-h-[44px] px-3 rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white font-bold text-xs cursor-pointer"
                  >
                    Catat
                  </button>
                </div>

                {activeCashEntries.length > 0 && (
                  <ul className="space-y-1.5 max-h-36 overflow-y-auto warm-scroll">
                    {activeCashEntries.map((entry) => (
                      <li
                        key={entry.id}
                        className="px-3 py-2 rounded-xl bg-[#FBF1E4] border border-[#E5D1B8] flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-[#3E2723]">
                          {entry.type === 'IN' ? 'Kas Masuk' : 'Kas Keluar'}:{' '}
                          {entry.note}
                        </span>
                        <span
                          className={`font-bold font-mono-num ${
                            entry.type === 'IN'
                              ? 'text-[#2E7D32]'
                              : 'text-[#C62828]'
                          }`}
                        >
                          {entry.type === 'IN' ? '+' : '-'}
                          {formatRupiah(entry.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Kolom Kanan: Tutup Shift */}
            <form
              onSubmit={handleRequestCloseShift}
              className="lg:col-span-5 bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl p-6 space-y-4"
            >
              <div className="flex items-center gap-2.5">
                <Wallet className="w-5 h-5 text-[#6F4E37]" />
                <h3 className="font-display font-bold text-lg text-[#3E2723]">
                  Tutup Shift & Hitung Uang
                </h3>
              </div>
              <p className="text-xs text-[#6D4C41] leading-relaxed">
                Hitung semua uang tunai yang ada di laci kasir sekarang, lalu ketik hasilnya di bawah untuk melihat selisih otomatis.
              </p>

              <div>
                <label
                  htmlFor="actual-cash-input"
                  className="block text-sm font-bold text-[#3E2723] mb-1.5"
                >
                  Total Uang Fisik di Laci
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-[#6F4E37]">
                    Rp
                  </span>
                  <input
                    id="actual-cash-input"
                    type="text"
                    inputMode="numeric"
                    value={
                      actualCashInput === ''
                        ? ''
                        : numericActual.toLocaleString('id-ID')
                    }
                    onChange={(e) =>
                      setActualCashInput(e.target.value.replace(/\D/g, ''))
                    }
                    placeholder="Contoh: 350000"
                    className="w-full min-h-[50px] pl-12 pr-4 rounded-xl bg-white border-2 border-[#D7C0A5] font-display font-bold text-lg font-mono-num text-[#3E2723]"
                  />
                </div>
              </div>

              {actualCashInput !== '' && liveSummary && (
                <div
                  className={`p-3.5 rounded-xl border text-sm font-bold flex items-center justify-between ${
                    liveVariance === 0
                      ? 'bg-[#E8F5E9] border-[#4CAF50]/50 text-[#1B5E20]'
                      : 'bg-[#FFF8E1] border-[#F59E0B]/50 text-[#78350F]'
                  }`}
                >
                  <span>
                    {liveVariance === 0
                      ? 'Uang Laci Cocok Pas!'
                      : liveVariance > 0
                        ? 'Selisih Lebih (+)'
                        : 'Selisih Kurang (-)'}
                  </span>
                  <span className="font-mono-num text-base">
                    {formatRupiah(liveVariance)}
                  </span>
                </div>
              )}

              <div>
                <label
                  htmlFor="close-shift-notes"
                  className="block text-xs font-bold text-[#3E2723] mb-1"
                >
                  Catatan Shift (Opsional)
                </label>
                <input
                  id="close-shift-notes"
                  type="text"
                  value={shiftNotes}
                  onChange={(e) => setShiftNotes(e.target.value)}
                  placeholder="Contoh: Uang receh Rp 5.000 habis"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D7C0A5] text-sm text-[#3E2723]"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[50px] rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>Tutup Shift & Buat Laporan</span>
              </button>
            </form>
          </div>
        )}

        {/* Riwayat Shift Per Kasir */}
        <div className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-6 space-y-4">
          <h3 className="font-display font-bold text-lg text-[#3E2723]">
            Riwayat Shift Kasir
          </h3>
          {shiftHistory.length === 0 ? (
            <p className="text-sm text-[#6D4C41]">
              Belum ada shift yang ditutup hari ini. Setelah kasir menutup shift, riwayatnya akan tersimpan di sini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E5D1B8] text-xs font-bold text-[#6D4C41]">
                    <th className="py-2.5 pr-4">Kasir</th>
                    <th className="py-2.5 pr-4">Waktu Buka - Tutup</th>
                    <th className="py-2.5 pr-4 text-right">Modal Awal</th>
                    <th className="py-2.5 pr-4 text-right">Sistem</th>
                    <th className="py-2.5 pr-4 text-right">Uang Fisik</th>
                    <th className="py-2.5 text-right">Selisih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5E6D3]">
                  {shiftHistory.map((sh) => (
                    <tr key={sh.id} className="hover:bg-[#FBF1E4]/50">
                      <td className="py-3 pr-4 font-bold text-[#3E2723]">
                        {sh.cashierName}
                        {sh.notes && (
                          <div className="text-xs font-normal text-[#6D4C41]">
                            {sh.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#6D4C41] font-mono-num">
                        {new Date(sh.openedAt).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        -{' '}
                        {sh.closedAt
                          ? new Date(sh.closedAt).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '-'}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono-num text-[#3E2723]">
                        {formatRupiah(sh.openingCash)}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono-num text-[#3E2723]">
                        {formatRupiah(sh.expectedCash)}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono-num text-[#3E2723]">
                        {formatRupiah(sh.actualCash ?? 0)}
                      </td>
                      <td
                        className={`py-3 text-right font-mono-num font-bold ${
                          (sh.variance ?? 0) === 0
                            ? 'text-[#2E7D32]'
                            : 'text-[#C62828]'
                        }`}
                      >
                        {formatRupiah(sh.variance ?? 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={showCloseConfirm}
        title="Tutup Shift Kasir?"
        description={`Pastikan uang fisik yang Anda hitung sudah benar sejumlah ${formatRupiah(numericActual)}. Setelah ditutup, shift tidak dapat dilanjutkan kembali.`}
        confirmLabel="Ya, Tutup Shift"
        variant="warning"
        onCancel={() => setShowCloseConfirm(false)}
        onConfirm={handleConfirmCloseShift}
      />
    </div>
  );
};
