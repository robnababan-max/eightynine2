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
          {/* --- PERBAIKAN DI SINI --- */}
          {printWatermark?.userName || currentUser?.displayName || currentUser?.username || 'Kasir'} ·{' '}
          {printWatermark?.generatedAt || new Date().toLocaleString('id-ID')}
        </div>
        {/* ... Sisa kode UI di bawahnya tetap sama ... */}
