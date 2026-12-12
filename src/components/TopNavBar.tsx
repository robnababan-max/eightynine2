import React, { useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  Clock,
  Gift,
  GraduationCap,
  HelpCircle,
  Maximize2,
  Minimize2,
  Package,
  RotateCcw,
  Store,
  UserCheck,
} from 'lucide-react';
import { usePosStore } from '../store/usePosStore';
import { ActiveTab } from '../types/pos';
import { canAccessFinancialReports } from '../utils/posLogic';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './pwa/PWAInstallButton';

/**
 * Navigasi responsif 3-zona Kasir UMKM Pro:
 * - Zona 1: Brand Kasir UMKM Pro
 * - Zona 2: Navigasi Modul (Kasir, Produk, Pesanan, Member & Promo, Shift, Laporan [Owner/Manajer])
 * - Zona 3: Utilitas (Install PWA, Latihan, Bantuan, Akun, Fullscreen)
 */
export const TopNavBar: React.FC = () => {
  const activeTab = usePosStore((s) => s.activeTab);
  const setActiveTab = usePosStore((s) => s.setActiveTab);
  const isTrainingMode = usePosStore((s) => s.isTrainingMode);
  const toggleTrainingMode = usePosStore((s) => s.toggleTrainingMode);
  const resetTrainingData = usePosStore((s) => s.resetTrainingData);
  const setShowQuickGuide = usePosStore((s) => s.setShowQuickGuide);
  const currentUser = usePosStore((s) => s.currentUser);
  const setShowAccountModal = usePosStore((s) => s.setShowAccountModal);
  const heldOrders = usePosStore((s) =>
    s.isTrainingMode ? s.trainingHeldOrders : s.heldOrders
  );

  // --- PERBAIKAN: Tambahan .trim() dan fallback 'Kasir' ---
  const shortUserLabel =
    currentUser?.displayName?.trim()?.split(' ')[0] ||
    currentUser?.username ||
    'Kasir';
  // -------------------------------------------------------
  
  const canSeeReports = canAccessFinancialReports(currentUser?.role);

  const [isFullscreen, setIsFullscreen] = useState(false);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Abaikan jika Fullscreen API dibatasi
    }
  };

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    tooltip: string;
    count?: number;
  }> = [
    {
      id: ActiveTab.POS,
      label: 'Kasir',
      icon: <Store className="w-4 h-4 lg:w-5 lg:h-5" />,
      tooltip: 'Layar kasir utama untuk membuat pesanan baru',
    },
    {
      id: ActiveTab.MENU,
      label: 'Produk',
      icon: <Package className="w-4 h-4 lg:w-5 lg:h-5" />,
      tooltip: 'Kelola produk, SKU/Barcode, stok FIFO, dan ekspor/impor CSV',
    },
    {
      id: ActiveTab.ORDERS,
      label: 'Pesanan',
      icon: <ClipboardList className="w-4 h-4 lg:w-5 lg:h-5" />,
      tooltip: 'Pesanan ditunda (Hold), cetak struk, Void & Refund PIN',
      count: heldOrders.length > 0 ? heldOrders.length : undefined,
    },
    {
      id: ActiveTab.LOYALTY,
      label: 'Member & Promo',
      icon: <Gift className="w-4 h-4 lg:w-5 lg:h-5" />,
      tooltip: 'Pelanggan, poin loyalitas, voucher & promo aktif',
    },
    {
      id: ActiveTab.SHIFT,
      label: 'Shift',
      icon: <Clock className="w-4 h-4 lg:w-5 lg:h-5" />,
      tooltip: 'Buka/tutup shift & rekonsiliasi uang laci kasir',
    },
    ...(canSeeReports
      ? [
          {
            id: ActiveTab.REPORTS,
            label: 'Laporan',
            icon: <BarChart3 className="w-4 h-4 lg:w-5 lg:h-5" />,
            tooltip:
              'Laporan Keuangan (Laba/Rugi FIFO, Neraca, Arus Kas & Audit Log) — Terproteksi PIN',
          },
        ]
      : []),
  ];

  return (
    <>
      <header className="no-print shrink-0 bg-[#FFFBF5] border-b border-[#E5D1B8] z-30">
        {isTrainingMode && (
          <div
            data-testid="training-banner"
            className="bg-[#D97706] text-white px-3 sm:px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span className="truncate">
                MODE LATIHAN — Transaksi simulasi tidak masuk laporan asli toko
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={resetTrainingData}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={toggleTrainingMode}
                className="px-2.5 py-1 rounded-lg bg-[#3E2723] hover:bg-[#2A1916] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Keluar
              </button>
            </div>
          </div>
        )}

        <div className="px-3 sm:px-4 xl:px-5 h-12 sm:h-14 lg:h-[64px] flex items-center justify-between gap-2 xl:gap-3">
          {/* Zona 1: Brand */}
          <div className="sm:hidden">
            <BrandLogo compact />
          </div>
          <div className="hidden sm:block shrink-0">
            <BrandLogo />
          </div>

          {/* Zona 2: Navigasi Utama (Desktop & Tablet Landscape lg+) */}
          <nav
            aria-label="Navigasi Utama Kasir"
            className="hidden lg:flex items-center gap-1 bg-[#F5E6D3]/70 p-1 rounded-xl border border-[#E5D1B8]"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  title={item.tooltip}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-h-[44px] px-2.5 xl:px-3 rounded-lg flex items-center gap-1.5 text-xs xl:text-sm font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#6F4E37] text-[#FFFBF5] shadow-sm'
                      : 'text-[#5D4037] hover:bg-[#FFFBF5]/80 hover:text-[#3E2723]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.count !== undefined && (
                    <span
                      className={`ml-0.5 px-1.5 py-0.5 rounded-md text-xs font-mono-num font-bold ${
                        isActive
                          ? 'bg-[#A3B18A] text-[#1E2A16]'
                          : 'bg-[#D97706] text-white'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zona 3: Utilitas Ringkas */}
          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton />

            <button
              type="button"
              onClick={toggleTrainingMode}
              title="Mode Latihan untuk belajar tanpa mempengaruhi stok atau laporan"
              className={`min-h-[40px] lg:min-h-[44px] px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isTrainingMode
                  ? 'bg-[#FEF3C7] border-[#D97706] text-[#92400E]'
                  : 'bg-[#FFFBF5] border-[#E5D1B8] text-[#6F4E37] hover:bg-[#F5E6D3]'
              }`}
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span className="hidden 2xl:inline">Mode Latihan</span>
              <span className="2xl:hidden">Latihan</span>
            </button>

            <button
              type="button"
              data-tour="help-button"
              onClick={() => setShowQuickGuide(true)}
              title="Panduan Cepat & Tur Kasir"
              className="min-h-[40px] lg:min-h-[44px] px-2.5 rounded-xl bg-[#A3B18A]/25 hover:bg-[#A3B18A]/40 border border-[#A3B18A] text-[#2F3E22] flex items-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 shrink-0" />
              <span className="hidden 2xl:inline">Bantuan</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAccountModal(true)}
              title="Akun, PIN Keamanan & Kelola Staf"
              aria-label="Pengaturan Akun & Logout"
              className="min-h-[40px] lg:min-h-[44px] px-2.5 rounded-xl bg-[#FFFBF5] border border-[#E5D1B8] text-[#3E2723] hover:bg-[#F5E6D3] flex items-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserCheck className="w-4 h-4 text-[#6F4E37] shrink-0" />
              <span className="hidden sm:inline max-w-[80px] truncate">
                {shortUserLabel}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Mode Layar Penuh'}
              aria-label={isFullscreen ? 'Keluar Layar Penuh' : 'Mode Layar Penuh'}
              className="hidden md:flex min-h-[40px] lg:min-h-[44px] min-w-[40px] lg:min-w-[44px] px-2 rounded-xl bg-[#FFFBF5] border border-[#E5D1B8] text-[#6F4E37] hover:bg-[#F5E6D3] items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4 shrink-0" />
              ) : (
                <Maximize2 className="w-4 h-4 shrink-0" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Bottom Tab Bar khusus HP & Tablet Portrait (< lg) */}
      <nav
        aria-label="Navigasi Bawah Kasir"
        className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FFFBF5] border-t border-[#E5D1B8] grid ${
          canSeeReports ? 'grid-cols-6' : 'grid-cols-5'
        } h-14 px-1 no-print`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl my-1 transition-colors cursor-pointer ${
                isActive
                  ? 'text-[#6F4E37] bg-[#F5E6D3]/70 font-extrabold'
                  : 'text-[#6D4C41] font-bold hover:bg-[#F5E6D3]/30'
              }`}
            >
              <div className="relative">
                {item.icon}
                {item.count !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 px-1.5 py-0.2 rounded-full bg-[#D97706] text-white text-[10px] font-mono-num font-bold leading-tight">
                    {item.count}
                  </span>
                )}
              </div>
              <span className="text-[10px] leading-tight truncate max-w-full px-0.5">
                {item.id === ActiveTab.LOYALTY ? 'Promo' : item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
