import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Title,
  Tooltip,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import {
  Award,
  BookOpen,
  Calendar,
  Download,
  FileText,
  History,
  KeyRound,
  Lock,
  Plus,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { usePosStore } from '../../store/usePosStore';
import {
  AdjustmentJournalEntry,
  OrderStatus,
  PaymentMethod,
  ReportPeriod,
} from '../../types/pos';
import {
  createReportVersionApi,
  fetchAuditLogsApi,
  unlockFinancialReports,
  verifyReportExport,
} from '../../utils/authClient';
import {
  aggregateSalesReport,
  buildTransactionsCsv,
  canAccessFinancialReports,
  computeFinancialStatements,
  formatRupiah,
  normalizeUserRole,
} from '../../utils/posLogic';
import { ManagerPinModal } from '../pos/ManagerPinModal';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend
);

const IDLE_LOGOUT_MS = 7 * 60 * 1000; // Auto-logout 7 menit idle

type FinanceSubTab =
  | 'SUMMARY'
  | 'LABA_RUGI'
  | 'NERACA_KAS'
  | 'VERSIONS_JOURNAL'
  | 'AUDIT_LOG';

/**
 * Halaman Laporan Keuangan Berlapis Keamanan (Owner / Manajer):
 * - Re-autentikasi PIN khusus Laporan Keuangan (3x salah -> kunci sementara)
 * - Auto-logout 7 menit idle + tombol Kunci Manual
 * - Read-Only: koreksi hanya via Jurnal Penyesuaian ber-PIN + versi laporan tersimpan
 * - Proteksi Ekspor CSV/PDF (PIN ulang + watermark "RAHASIA")
 * - Audit Trail khusus Owner
 */
export const ReportsView: React.FC = () => {
  const authToken = usePosStore((s) => s.authToken);
  const currentUser = usePosStore((s) => s.currentUser);
  const financeToken = usePosStore((s) => s.financeToken);
  const financeExpiresAt = usePosStore((s) => s.financeExpiresAt);
  const setFinanceSession = usePosStore((s) => s.setFinanceSession);
  const clearFinanceSession = usePosStore((s) => s.clearFinanceSession);

  const orders = usePosStore((s) =>
    s.isTrainingMode ? s.trainingOrders : s.orders
  );
  const products = usePosStore((s) =>
    s.isTrainingMode ? s.trainingMenuItems : s.menuItems
  );
  const cashEntries = usePosStore((s) =>
    s.isTrainingMode ? s.trainingCashEntries : s.cashEntries
  );
  const activeShift = usePosStore((s) =>
    s.isTrainingMode ? s.trainingActiveShift : s.activeShift
  );
  const adjustmentJournals = usePosStore((s) => s.adjustmentJournals);
  const reportVersions = usePosStore((s) => s.reportVersions);
  const setReportVersions = usePosStore((s) => s.setReportVersions);
  const auditLogs = usePosStore((s) => s.auditLogs);
  const setAuditLogs = usePosStore((s) => s.setAuditLogs);
  const addAdjustmentJournalWithAuth = usePosStore(
    (s) => s.addAdjustmentJournalWithAuth
  );
  const pushToast = usePosStore((s) => s.pushToast);

  const hasAccess = canAccessFinancialReports(currentUser?.role);
  const isOwner = normalizeUserRole(currentUser?.role) === 'OWNER';
  const isUnlocked =
    Boolean(financeToken) &&
    Boolean(financeExpiresAt) &&
    Date.now() < (financeExpiresAt ?? 0);

  // State re-auth PIN Laporan Keuangan
  const [unlockPin, setUnlockPin] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  // State Sub-tab & Filter
  const [subTab, setSubTab] = useState<FinanceSubTab>('SUMMARY');
  const [period, setPeriod] = useState<ReportPeriod>(ReportPeriod.DAILY);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  // State Jurnal Penyesuaian
  const [jrnType, setJrnType] =
    useState<AdjustmentJournalEntry['type']>('EXPENSE');
  const [jrnAmount, setJrnAmount] = useState('');
  const [pendingJournalPin, setPendingJournalPin] = useState<{
    type: AdjustmentJournalEntry['type'];
    amount: number;
  } | null>(null);

  // State Ekspor Terproteksi PIN
  const [exportModalFormat, setExportModalFormat] = useState<
    'CSV' | 'PDF' | null
  >(null);
  const [exportPin, setExportPin] = useState('');
  const [exportError, setExportError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [printWatermark, setPrintWatermark] = useState<{
    userName: string;
    generatedAt: string;
  } | null>(null);

  // Timer Auto-Logout 7 Menit Idle & Countdown Sesi Keuangan
  const lockReportsNow = useCallback(
    (reason?: string) => {
      clearFinanceSession();
      if (reason) {
        pushToast('warning', reason);
      }
    },
    [clearFinanceSession, pushToast]
  );

  useEffect(() => {
    if (!isUnlocked || !financeExpiresAt) return;

    let idleTimer: ReturnType<typeof setTimeout>;
    const resetIdleTimer = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        lockReportsNow(
          'Sesi Laporan Keuangan dikunci otomatis karena idle 7 menit.'
        );
      }, IDLE_LOGOUT_MS);
    };

    const events = ['mousemove', 'keydown', 'click', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetIdleTimer));
    resetIdleTimer();

    const updateCountdown = () => {
      const leftMs = Math.max(0, (financeExpiresAt ?? 0) - Date.now());
      setRemainingSeconds(Math.ceil(leftMs / 1000));
      if (leftMs <= 0) {
        lockReportsNow('Sesi Laporan Keuangan berakhir. Masukkan PIN ulang.');
      }
    };
    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);

    return () => {
      clearTimeout(idleTimer);
      clearInterval(interval);
      events.forEach((ev) => window.removeEventListener(ev, resetIdleTimer));
    };
  }, [isUnlocked, financeExpiresAt, lockReportsNow]);

  // Muat Audit Logs saat Owner membuka tab Audit Log
  useEffect(() => {
    if (
      subTab === 'AUDIT_LOG' &&
      isOwner &&
      isUnlocked &&
      authToken &&
      financeToken
    ) {
      fetchAuditLogsApi(authToken, financeToken)
        .then((logs) => setAuditLogs(logs))
        .catch(() => {});
    }
  }, [subTab, isOwner, isUnlocked, authToken, financeToken, setAuditLogs]);

  const report = useMemo(
    () =>
      aggregateSalesReport(
        orders,
        period,
        startDate || undefined,
        endDate || undefined,
        products
      ),
    [orders, period, startDate, endDate, products]
  );

  const financialStatements = useMemo(
    () =>
      computeFinancialStatements({
        orders,
        products,
        cashEntries,
        adjustments: adjustmentJournals,
        activeShift,
      }),
    [orders, products, cashEntries, adjustmentJournals, activeShift]
  );

  const filteredCompletedOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.status !== OrderStatus.COMPLETED) return false;
      const d = o.createdAt.slice(0, 10);
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      return true;
    });
  }, [orders, startDate, endDate]);

  const chartData = useMemo(
    () => ({
      labels:
        report.chartBuckets.length > 0
          ? report.chartBuckets.map((b) => b.label)
          : ['Belum Ada Data'],
      datasets: [
        {
          label: 'Omzet Penjualan (Rp)',
          data:
            report.chartBuckets.length > 0
              ? report.chartBuckets.map((b) => b.revenue)
              : [0],
          backgroundColor: '#6F4E37',
          hoverBackgroundColor: '#5A3E2B',
          borderRadius: 8,
          maxBarThickness: 48,
        },
      ],
    }),
    [report.chartBuckets]
  );

  const chartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx: { parsed: { y: number | null } }) =>
              `Omzet: ${formatRupiah(ctx.parsed.y ?? 0)}`,
          },
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            color: '#6D4C41',
            callback: (val: string | number) => formatRupiah(Number(val)),
          },
          grid: { color: 'rgba(111, 78, 55, 0.08)' },
        },
        x: {
          ticks: { color: '#3E2723', font: { weight: 700 } },
          grid: { display: false },
        },
      },
    }),
    []
  );

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError('');
    if (!unlockPin.trim() || !authToken) {
      setUnlockError('Masukkan PIN Keamanan Laporan terlebih dahulu.');
      return;
    }
    setUnlocking(true);
    try {
      const res = await unlockFinancialReports(authToken, unlockPin.trim());
      setFinanceSession(res.financeToken, res.expiresInMs);
      setUnlockPin('');
      pushToast('success', 'Akses Laporan Keuangan dibuka (Mode Read-Only).');
    } catch (err) {
      setUnlockError(
        err instanceof Error ? err.message : 'PIN Laporan Keuangan salah.'
      );
    } finally {
      setUnlocking(false);
    }
  };

  const handleConfirmProtectedExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exportModalFormat || !authToken || !financeToken) return;
    setExportError('');
    if (!exportPin.trim()) {
      setExportError('Masukkan PIN Keamanan untuk ekspor laporan.');
      return;
    }
    setExporting(true);
    try {
      const res = await verifyReportExport(authToken, financeToken, {
        pin: exportPin.trim(),
        format: exportModalFormat,
      });

      const wm = {
        userName: res.watermark.userName,
        generatedAt: new Date(res.watermark.generatedAt).toLocaleString('id-ID'),
      };

      if (exportModalFormat === 'CSV') {
        const csv = buildTransactionsCsv(filteredCompletedOrders, wm);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `RAHASIA-Laporan-Kasir-UMKM-Pro-${new Date()
          .toISOString()
          .slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        pushToast('success', 'Ekspor Excel (.csv) ber-watermark RAHASIA selesai!');
      } else {
        setPrintWatermark(wm);
        setTimeout(() => {
          window.print();
        }, 120);
      }

      setExportPin('');
      setExportModalFormat(null);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Verifikasi PIN ekspor gagal.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleSaveReportVersion = async () => {
    if (!authToken || !financeToken) return;
    try {
      const res = await createReportVersionApi(authToken, financeToken, {
        reportType: 'LABA_RUGI',
        periodLabel:
          startDate && endDate
            ? `${startDate} s/d ${endDate}`
            : `Rekap ${new Date().toLocaleDateString('id-ID')}`,
        note: 'Snapshot versi laporan terkunci',
        snapshotJson: {
          totalRevenue: financialStatements.labaRugi.netSales,
          totalHpp: financialStatements.labaRugi.totalHpp,
          grossProfit: financialStatements.labaRugi.grossProfit,
          netProfit: financialStatements.labaRugi.netProfit,
          totalTransactions: report.totalTransactions,
        },
      });
      setReportVersions([res.version, ...reportVersions]);
      pushToast(
        'success',
        `Versi Laporan v${res.version.version} berhasil diarsipkan.`
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Gagal menyimpan versi laporan.'
      );
    }
  };

  // Guard 1: Hak akses RBAC
  if (!hasAccess) {
    return (
      <div className="h-full flex items-center justify-center p-6">
        <div className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-md w-full p-6 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFEBEE] text-[#C62828] flex items-center justify-center">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h2 className="font-display font-bold text-lg text-[#3E2723]">
            Akses Dibatasi (Owner / Manajer)
          </h2>
          <p className="text-sm text-[#6D4C41]">
            Menu Laporan Keuangan, Laba/Rugi, HPP FIFO, dan Audit Log hanya dapat diakses oleh akun Manajer atau Owner.
          </p>
        </div>
      </div>
    );
  }

  // Guard 2: Modal Re-Autentikasi PIN Khusus Laporan Keuangan
  if (!isUnlocked) {
    return (
      <div className="h-full overflow-y-auto flex items-center justify-center p-4 sm:p-6">
        <form
          onSubmit={handleUnlockSubmit}
          className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl animate-pop-in"
        >
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#6F4E37] text-white flex items-center justify-center shrink-0">
              <KeyRound className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg text-[#3E2723]">
                Buka Laporan Keuangan
              </h1>
              <p className="text-xs text-[#6D4C41]">
                Sesi terpisah · Read-Only · Auto-logout 7 menit idle
              </p>
            </div>
          </div>

          <p className="text-xs text-[#5D4037] leading-relaxed bg-[#FBF1E4] p-3 rounded-xl border border-[#E5D1B8]">
            Masukkan <strong>PIN Laporan Keuangan</strong> (atau password akun jika belum mengatur PIN terpisah). Percobaan salah 3x akan mengunci akses sementara selama 5 menit dan tercatat di Audit Trail.
          </p>

          {unlockError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#FFEBEE] border border-[#E53935]/40 text-xs font-bold text-[#B71C1C]"
            >
              {unlockError}
            </div>
          )}

          <div>
            <label
              htmlFor="finance-unlock-pin"
              className="block text-xs font-bold text-[#3E2723] mb-1.5"
            >
              PIN Keamanan Laporan Keuangan *
            </label>
            <input
              id="finance-unlock-pin"
              type="password"
              inputMode="numeric"
              value={unlockPin}
              onChange={(e) => setUnlockPin(e.target.value)}
              placeholder="Masukkan PIN..."
              className="w-full min-h-[48px] px-4 rounded-xl bg-white border-2 border-[#D7C0A5] font-mono-num font-bold text-lg tracking-widest text-[#3E2723]"
            />
          </div>

          <button
            type="submit"
            disabled={unlocking}
            className="w-full min-h-[48px] rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="w-5 h-5" />
            <span>{unlocking ? 'Memverifikasi...' : 'Buka Akses Laporan'}</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto warm-scroll p-4 lg:p-6 pb-24 lg:pb-6">
      <div className="max-w-6xl mx-auto space-y-5 print-only-report">
        {/* Watermark Rahasia (tampil pada printout / PDF) */}
        <div className="hidden print:block border-2 border-red-700 p-2 mb-3 text-center text-xs font-mono-num font-bold text-red-700">
          RAHASIA · DOKUMEN KEUANGAN KASIR UMKM PRO · DICETAK OLEH:{' '}
          {printWatermark?.userName || currentUser?.displayName} ·{' '}
          {printWatermark?.generatedAt || new Date().toLocaleString('id-ID')}
        </div>

        {/* Header & Tombol Export Terproteksi */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-[#3E2723]">
                Laporan Keuangan (Mode Read-Only)
              </h1>
              <span className="text-xs font-mono-num font-bold text-[#6F4E37]">
                · Sesi Aman ({Math.floor(remainingSeconds / 60)}:
                {String(remainingSeconds % 60).padStart(2, '0')})
              </span>
            </div>
            <p className="text-sm text-[#6D4C41] mt-0.5">
              Angka final tidak dapat diubah langsung. Koreksi hanya melalui Jurnal Penyesuaian ber-PIN Manajer.
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setExportModalFormat('CSV')}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#A3B18A]/35 hover:bg-[#A3B18A]/55 border border-[#6E8254] text-[#1E2A16] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV (PIN)</span>
            </button>

            <button
              type="button"
              onClick={() => setExportModalFormat('PDF')}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>Cetak PDF (PIN)</span>
            </button>

            <button
              type="button"
              onClick={() =>
                lockReportsNow('Laporan Keuangan dikunci kembali.')
              }
              className="min-h-[44px] px-3.5 rounded-xl bg-[#FFEBEE] hover:bg-[#E53935] text-[#C62828] hover:text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>Kunci</span>
            </button>
          </div>
        </div>

        {/* Sub-navigasi Modul Laporan */}
        <div className="no-print flex flex-wrap items-center gap-1.5 bg-[#FFFBF5] p-1.5 rounded-xl border border-[#E5D1B8]">
          {[
            { id: 'SUMMARY' as const, label: 'Rekap Omzet & Terlaris' },
            { id: 'LABA_RUGI' as const, label: 'Laba / Rugi (FIFO)' },
            { id: 'NERACA_KAS' as const, label: 'Neraca & Arus Kas' },
            {
              id: 'VERSIONS_JOURNAL' as const,
              label: `Jurnal & Versi (${reportVersions.length})`,
            },
            {
              id: 'AUDIT_LOG' as const,
              label: isOwner ? 'Audit Trail (Owner)' : 'Audit Trail 🔒',
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ${
                subTab === tab.id
                  ? 'bg-[#6F4E37] text-white'
                  : 'text-[#5D4037] hover:bg-[#F5E6D3]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Konten Sub-tab 1: Rekap Omzet & Produk Terlaris */}
        {subTab === 'SUMMARY' && (
          <>
            <div className="no-print bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-1.5 bg-[#F5E6D3]/70 p-1 rounded-xl border border-[#E5D1B8]">
                {[
                  ReportPeriod.DAILY,
                  ReportPeriod.WEEKLY,
                  ReportPeriod.MONTHLY,
                ].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriod(p)}
                    className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-bold cursor-pointer ${
                      period === p
                        ? 'bg-[#6F4E37] text-white'
                        : 'text-[#5D4037] hover:bg-white'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#6D4C41]">
                  <Calendar className="w-4 h-4" />
                  <input
                    type="date"
                    aria-label="Tanggal mulai"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="min-h-[40px] px-2.5 rounded-lg bg-white border border-[#D7C0A5] text-xs font-bold text-[#3E2723]"
                  />
                  <span>s/d</span>
                  <input
                    type="date"
                    aria-label="Tanggal akhir"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="min-h-[40px] px-2.5 rounded-lg bg-white border border-[#D7C0A5] text-xs font-bold text-[#3E2723]"
                  />
                </div>
                {(startDate || endDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStartDate('');
                      setEndDate('');
                    }}
                    className="min-h-[40px] px-3 rounded-lg bg-[#F5E6D3] text-xs font-bold text-[#6F4E37] cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-5 flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-[#6D4C41]">
                    Total Omzet & Laba Kotor
                  </div>
                  <div className="font-display font-extrabold text-2xl text-[#3E2723] font-mono-num mt-1">
                    {formatRupiah(report.totalRevenue)}
                  </div>
                  <div className="text-xs text-[#2E7D32] font-bold font-mono-num mt-1">
                    Laba Kotor FIFO: {formatRupiah(report.grossProfit)}
                  </div>
                </div>
                <div className="w-11 h-11 rounded-xl bg-[#E8F5E9] text-[#2E7D32] flex items-center justify-center shrink-0">
                  <TrendingUp className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-5 flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-[#6D4C41]">
                    Transaksi Sukses
                  </div>
                  <div className="font-display font-extrabold text-2xl text-[#3E2723] font-mono-num mt-1">
                    {report.totalTransactions} Transaksi
                  </div>
                  <div className="text-xs text-[#8D6E63] font-mono-num mt-1">
                    HPP FIFO: {formatRupiah(report.totalHpp)}
                  </div>
                </div>
                <div className="w-11 h-11 rounded-xl bg-[#F5E6D3] text-[#6F4E37] flex items-center justify-center shrink-0">
                  <Receipt className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#6D4C41]">
                    Produk Terlaris
                  </div>
                  <div className="font-display font-extrabold text-lg text-[#3E2723] mt-1 truncate">
                    {report.topProduct ? report.topProduct.name : 'Belum ada data'}
                  </div>
                  <div className="text-xs text-[#8D6E63] mt-1 font-mono-num">
                    {report.topProduct
                      ? `${report.topProduct.quantity} terjual · ${formatRupiah(
                          report.topProduct.revenue
                        )}`
                      : '-'}
                  </div>
                </div>
                <div className="w-11 h-11 rounded-xl bg-[#A3B18A]/35 text-[#2F3E22] flex items-center justify-center shrink-0">
                  <Award className="w-6 h-6" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-5">
                <h2 className="font-display font-bold text-base text-[#3E2723] mb-4">
                  Grafik Omzet ({period})
                </h2>
                <div className="h-[260px] w-full">
                  <Bar data={chartData} options={chartOptions} />
                </div>
              </div>

              <div className="lg:col-span-4 bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-5 space-y-3">
                <h2 className="font-display font-bold text-base text-[#3E2723]">
                  Rekap Metode Pembayaran
                </h2>
                {([
                  { key: PaymentMethod.CASH, label: 'Tunai', accent: 'bg-[#4CAF50]' },
                  { key: PaymentMethod.QRIS, label: 'QRIS', accent: 'bg-[#6F4E37]' },
                  { key: PaymentMethod.DEBIT, label: 'Kartu / Debit', accent: 'bg-[#A3B18A]' },
                  { key: PaymentMethod.TRANSFER, label: 'Transfer Bank', accent: 'bg-[#D97706]' },
                  { key: PaymentMethod.VOUCHER, label: 'Voucher', accent: 'bg-[#0284C7]' },
                ] as Array<{
                  key: Exclude<PaymentMethod, PaymentMethod.SPLIT>;
                  label: string;
                  accent: string;
                }>).map((m) => {
                  const stat = report.paymentBreakdown[m.key];
                  const pct =
                    report.totalRevenue > 0
                      ? Math.round((stat.total / report.totalRevenue) * 100)
                      : 0;
                  return (
                    <div
                      key={m.key}
                      className="p-3 rounded-xl bg-[#FBF1E4]/70 border border-[#E5D1B8] space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-[#3E2723]">
                        <span>{m.label}</span>
                        <span className="font-mono-num">
                          {formatRupiah(stat.total)}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#E5D1B8] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${m.accent}`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-[#6D4C41] font-mono-num">
                        <span>{stat.count}x</span>
                        <span>{pct}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* Konten Sub-tab 2: Laporan Laba / Rugi (FIFO) */}
        {subTab === 'LABA_RUGI' && (
          <div className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5D1B8] pb-3">
              <div>
                <h2 className="font-display font-bold text-lg text-[#3E2723]">
                  Laporan Laba / Rugi (Perhitungan HPP FIFO)
                </h2>
                <p className="text-xs text-[#6D4C41]">
                  Read-Only · Terintegrasi dengan batch pembelian stok & jurnal penyesuaian
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveReportVersion}
                className="no-print min-h-[40px] px-4 rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <History className="w-4 h-4" />
                <span>Simpan Versi Snapshot</span>
              </button>
            </div>

            <div className="space-y-2.5 text-sm font-mono-num max-w-2xl">
              {[
                {
                  label: 'Penjualan Kotor (Gross Sales)',
                  val: financialStatements.labaRugi.grossSales,
                },
                {
                  label: 'Potongan Diskon & Promo',
                  val: -financialStatements.labaRugi.totalDiscount,
                },
                {
                  label: 'Penjualan Bersih (Net Sales di luar Pajak)',
                  val: financialStatements.labaRugi.netSales,
                  bold: true,
                },
                {
                  label: 'Harga Pokok Penjualan (HPP FIFO + Koreksi)',
                  val: -financialStatements.labaRugi.totalHpp,
                },
                {
                  label: `Laba Kotor (Gross Margin ${financialStatements.labaRugi.grossMarginPct}%)`,
                  val: financialStatements.labaRugi.grossProfit,
                  bold: true,
                  highlight: 'text-[#2E7D32]',
                },
                {
                  label: 'Pendapatan Penyesuaian Lainnya',
                  val: financialStatements.labaRugi.adjustmentIncome,
                },
                {
                  label: 'Beban Operasional / Penyesuaian',
                  val: -financialStatements.labaRugi.adjustmentExpense,
                },
                {
                  label: 'LABA BERSIH USAHA (Net Profit)',
                  val: financialStatements.labaRugi.netProfit,
                  bold: true,
                  highlight: 'text-[#1B5E20] text-lg',
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className={`flex items-center justify-between py-2 border-b border-[#F5E6D3] ${
                    row.bold ? 'font-extrabold text-[#3E2723]' : 'text-[#5D4037]'
                  }`}
                >
                  <span className="font-sans">{row.label}</span>
                  <span className={row.highlight || ''}>
                    {formatRupiah(row.val)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Konten Sub-tab 3: Neraca Ringkas & Arus Kas */}
        {subTab === 'NERACA_KAS' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-6 space-y-3">
              <h2 className="font-display font-bold text-lg text-[#3E2723] border-b border-[#E5D1B8] pb-2">
                Neraca Ringkas (Balance Sheet)
              </h2>
              <div className="space-y-2 text-sm font-mono-num">
                <div className="flex justify-between py-1.5 border-b border-[#F5E6D3]">
                  <span className="font-sans">Kas Tunai di Laci/Tangan</span>
                  <span className="font-bold">
                    {formatRupiah(financialStatements.neraca.cashOnHand)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#F5E6D3]">
                  <span className="font-sans">Piutang QRIS / Kartu / Transfer</span>
                  <span className="font-bold">
                    {formatRupiah(financialStatements.neraca.nonCashReceivable)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#F5E6D3]">
                  <span className="font-sans">Nilai Persediaan Stok (FIFO)</span>
                  <span className="font-bold">
                    {formatRupiah(financialStatements.neraca.inventoryValuation)}
                  </span>
                </div>
                <div className="flex justify-between py-2 font-extrabold text-[#3E2723] border-b-2 border-[#E5D1B8]">
                  <span className="font-sans">TOTAL ASET</span>
                  <span>{formatRupiah(financialStatements.neraca.totalAssets)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#F5E6D3]">
                  <span className="font-sans">Kewajiban Pajak (PPN/PB1)</span>
                  <span>{formatRupiah(financialStatements.neraca.taxPayable)}</span>
                </div>
                <div className="flex justify-between py-1.5 font-extrabold text-[#6F4E37]">
                  <span className="font-sans">Modal & Ekuitas Pemilik</span>
                  <span>{formatRupiah(financialStatements.neraca.ownerEquity)}</span>
                </div>
              </div>
            </div>

            <div className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-6 space-y-3">
              <h2 className="font-display font-bold text-lg text-[#3E2723] border-b border-[#E5D1B8] pb-2">
                Laporan Arus Kas (Cash Flow)
              </h2>
              <div className="space-y-2 text-sm font-mono-num">
                <div className="flex justify-between py-1.5 border-b border-[#F5E6D3]">
                  <span className="font-sans">Kas Masuk Penjualan</span>
                  <span className="font-bold text-[#2E7D32]">
                    +{formatRupiah(financialStatements.arusKas.cashInFromSales)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#F5E6D3]">
                  <span className="font-sans">Kas Masuk Laci Shift</span>
                  <span className="font-bold text-[#2E7D32]">
                    +{formatRupiah(financialStatements.arusKas.cashInDrawer)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#F5E6D3]">
                  <span className="font-sans">Pengeluaran Operasional & Laci</span>
                  <span className="font-bold text-[#C62828]">
                    -{formatRupiah(financialStatements.arusKas.cashOutOperational)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#F5E6D3]">
                  <span className="font-sans">Pengembalian Retur / Refund</span>
                  <span className="font-bold text-[#C62828]">
                    -{formatRupiah(financialStatements.arusKas.cashOutRefund)}
                  </span>
                </div>
                <div className="flex justify-between py-2 font-extrabold text-base text-[#1B5E20]">
                  <span className="font-sans">ARUS KAS BERSIH</span>
                  <span>
                    {formatRupiah(financialStatements.arusKas.netCashFlow)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Konten Sub-tab 4: Jurnal Penyesuaian (PIN) & Versi Laporan */}
        {subTab === 'VERSIONS_JOURNAL' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-display font-bold text-[#3E2723]">
                <BookOpen className="w-4 h-4 text-[#6F4E37]" />
                <span>Buat Jurnal Penyesuaian (Wajib PIN)</span>
              </div>
              <p className="text-xs text-[#6D4C41]">
                Laporan final tidak dapat diedit langsung. Setiap koreksi dicatat sebagai jurnal penyesuaian dan versi laporan lama tetap tersimpan.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const amt = Number(jrnAmount.replace(/\D/g, '')) || 0;
                  if (amt <= 0) {
                    pushToast('error', 'Nominal penyesuaian harus > Rp 0.');
                    return;
                  }
                  setPendingJournalPin({ type: jrnType, amount: amt });
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-bold text-[#3E2723] mb-1">
                    Jenis Penyesuaian
                  </label>
                  <select
                    value={jrnType}
                    onChange={(e) =>
                      setJrnType(
                        e.target.value as AdjustmentJournalEntry['type']
                      )
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm font-bold"
                  >
                    <option value="EXPENSE">Beban Operasional / Biaya</option>
                    <option value="INCOME">Pendapatan Lainnya</option>
                    <option value="COGS_CORRECTION">Koreksi HPP FIFO</option>
                    <option value="CASH_ADJUSTMENT">Penyesuaian Kas</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#3E2723] mb-1">
                    Nominal (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={(
                      Number(jrnAmount.replace(/\D/g, '')) || 0
                    ).toLocaleString('id-ID')}
                    onChange={(e) =>
                      setJrnAmount(e.target.value.replace(/\D/g, ''))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D7C0A5] font-mono-num font-bold"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Ajukan dengan PIN Manajer</span>
                </button>
              </form>

              {adjustmentJournals.length > 0 && (
                <div className="pt-3 border-t border-[#E5D1B8] space-y-2">
                  <div className="text-xs font-bold text-[#6D4C41]">
                    Riwayat Jurnal Penyesuaian ({adjustmentJournals.length}):
                  </div>
                  {adjustmentJournals.slice(0, 6).map((j) => (
                    <div
                      key={j.id}
                      className="p-2.5 rounded-xl bg-[#FBF1E4] border border-[#E5D1B8] text-xs"
                    >
                      <div className="flex justify-between font-bold text-[#3E2723]">
                        <span>{j.type}</span>
                        <span className="font-mono-num">
                          {formatRupiah(j.amount)}
                        </span>
                      </div>
                      <div className="text-[#6D4C41] mt-0.5">
                        {j.reason} · Disetujui: {j.authorizedBy}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-[#3E2723]">
                  Arsip Versi Laporan (Read-Only Snapshot)
                </h2>
                <button
                  type="button"
                  onClick={handleSaveReportVersion}
                  className="min-h-[38px] px-3 rounded-lg bg-[#4CAF50] text-white text-xs font-bold cursor-pointer"
                >
                  + Simpan Versi Baru
                </button>
              </div>
              {reportVersions.length === 0 ? (
                <p className="text-sm text-[#6D4C41]">
                  Belum ada versi laporan yang disimpan. Klik "+ Simpan Versi Baru" untuk mengunci snapshot angka keuangan saat ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {reportVersions.map((v) => (
                    <div
                      key={v.id}
                      className="p-3.5 rounded-xl bg-white border border-[#E5D1B8] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-display font-bold text-sm text-[#3E2723]">
                          Versi v{v.version} · {v.periodLabel}
                        </div>
                        <div className="text-[#6D4C41]">
                          Disimpan oleh {v.createdBy} ·{' '}
                          {new Date(v.createdAt).toLocaleString('id-ID')}
                        </div>
                      </div>
                      <div className="text-right font-mono-num">
                        <div className="font-bold text-[#2E7D32]">
                          Laba Bersih: {formatRupiah(v.snapshotJson.netProfit)}
                        </div>
                        <div className="text-[#8D6E63]">
                          Omzet: {formatRupiah(v.snapshotJson.totalRevenue)} (
                          {v.snapshotJson.totalTransactions} trx)
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Konten Sub-tab 5: Audit Trail (Khusus Owner) */}
        {subTab === 'AUDIT_LOG' && (
          <div className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-5 space-y-4">
            {!isOwner ? (
              <div className="p-6 text-center space-y-2">
                <Lock className="w-8 h-8 text-[#C62828] mx-auto" />
                <h3 className="font-display font-bold text-base text-[#3E2723]">
                  Audit Trail Khusus Owner
                </h3>
                <p className="text-xs text-[#6D4C41]">
                  Catatan akses laporan, percobaan PIN gagal, void, refund, dan perubahan stok hanya dapat dilihat oleh Owner dan tidak dapat dihapus.
                </p>
              </div>
            ) : (
              <>
                <div>
                  <h2 className="font-display font-bold text-base text-[#3E2723]">
                    Audit Trail Sistem (Immutable · Khusus Owner)
                  </h2>
                  <p className="text-xs text-[#6D4C41]">
                    Mencatat akses laporan, percobaan PIN gagal, ekspor dokumen, void/refund, koreksi stok, dan jurnal penyesuaian.
                  </p>
                </div>

                {auditLogs.length === 0 ? (
                  <p className="text-sm text-[#6D4C41]">
                    Belum ada catatan audit terbaru.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E5D1B8] font-bold text-[#6D4C41]">
                          <th className="py-2 pr-3">Waktu</th>
                          <th className="py-2 pr-3">User (Role)</th>
                          <th className="py-2 pr-3">Aksi</th>
                          <th className="py-2 pr-3">Detail Perubahan</th>
                          <th className="py-2">Perangkat / IP</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F5E6D3]">
                        {auditLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-[#FBF1E4]/50">
                            <td className="py-2 pr-3 font-mono-num whitespace-nowrap">
                              {new Date(log.createdAt).toLocaleString('id-ID')}
                            </td>
                            <td className="py-2 pr-3 font-bold">
                              {log.userName} ({log.userRole})
                            </td>
                            <td className="py-2 pr-3 font-mono-num font-bold text-[#6F4E37]">
                              {log.action}
                            </td>
                            <td className="py-2 pr-3 text-[#3E2723]">
                              {log.oldValue ? `${log.oldValue} → ` : ''}
                              {log.newValue || log.recordId}
                            </td>
                            <td className="py-2 font-mono-num text-[11px] text-[#8D6E63]">
                              {log.ip || '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Modal PIN Manajer untuk Jurnal Penyesuaian */}
      <ManagerPinModal
        isOpen={Boolean(pendingJournalPin)}
        title="Otorisasi Jurnal Penyesuaian"
        description={
          pendingJournalPin
            ? `Catat jurnal ${pendingJournalPin.type} senilai ${formatRupiah(pendingJournalPin.amount)}. Versi laporan sebelumnya tetap tersimpan.`
            : ''
        }
        actionName="ADJUSTMENT_JOURNAL"
        reasonPlaceholder="Contoh: Biaya listrik & air bulan ini / koreksi opname"
        onClose={() => setPendingJournalPin(null)}
        onAuthorized={({ authorizedBy, reason }) => {
          if (pendingJournalPin) {
            addAdjustmentJournalWithAuth({
              type: pendingJournalPin.type,
              amount: pendingJournalPin.amount,
              reason,
              authorizedBy,
            });
          }
          setPendingJournalPin(null);
          setJrnAmount('');
        }}
      />

      {/* Modal Verifikasi PIN Ulang untuk Ekspor CSV / PDF */}
      {exportModalFormat && (
        <div
          className="fixed inset-0 z-50 bg-[#3E2723]/70 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmProtectedExport}
            className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-md w-full overflow-hidden shadow-2xl animate-pop-in"
          >
            <div className="px-5 py-3.5 bg-[#F5E6D3]/80 border-b border-[#E5D1B8] flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#3E2723]">
                Verifikasi PIN Ekspor ({exportModalFormat})
              </h3>
              <button
                type="button"
                onClick={() => setExportModalFormat(null)}
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white border border-[#E5D1B8] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <p className="text-xs text-[#5D4037]">
                Demi keamanan data keuangan, ekspor {exportModalFormat} memerlukan verifikasi PIN ulang dan akan menyertakan watermark <strong>"RAHASIA"</strong> atas nama Anda.
              </p>
              {exportError && (
                <div className="p-2.5 rounded-xl bg-[#FFEBEE] border border-[#E53935]/40 text-xs font-bold text-[#B71C1C]">
                  {exportError}
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-[#3E2723] mb-1">
                  Masukkan PIN Laporan Keuangan *
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={exportPin}
                  onChange={(e) => setExportPin(e.target.value)}
                  placeholder="PIN Anda..."
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-white border-2 border-[#D7C0A5] font-mono-num font-bold tracking-widest"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-[#F5E6D3]/60 border-t border-[#E5D1B8] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExportModalFormat(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[#D7C0A5] bg-white text-sm font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={exporting}
                className="min-h-[44px] px-5 rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white font-bold text-sm cursor-pointer"
              >
                {exporting ? 'Memverifikasi...' : `Unduh ${exportModalFormat}`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
