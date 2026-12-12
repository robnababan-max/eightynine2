/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { CreditCard, ShoppingBag } from 'lucide-react';
import { AccountSettingsModal } from './components/auth/AccountSettingsModal';
import { LoginScreen } from './components/auth/LoginScreen';
import { OnboardingTour } from './components/help/OnboardingTour';
import { QuickGuideModal } from './components/help/QuickGuideModal';
import { LoyaltyPromoView } from './components/loyalty/LoyaltyPromoView';
import { MenuManageView } from './components/menu/MenuManageView';
import { ProductFormModal } from './components/menu/ProductFormModal';
import { StoreSettingsModal } from './components/menu/StoreSettingsModal';
import { OrdersView } from './components/orders/OrdersView';
import { CartPanel } from './components/pos/CartPanel';
import { MenuGrid } from './components/pos/MenuGrid';
import { PaymentModal } from './components/pos/PaymentModal';
import { ReceiptModal } from './components/pos/ReceiptModal';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { ReportsView } from './components/reports/ReportsView';
import { ShiftView } from './components/shift/ShiftView';
import { ToastFeedback } from './components/ToastFeedback';
import { TopNavBar } from './components/TopNavBar';
import { usePosRealtimeSync } from './hooks/usePosRealtimeSync';
import { usePosStore } from './store/usePosStore';
import { ActiveTab, Order } from './types/pos';
import {
  calculateCartSummary,
  canAccessFinancialReports,
  formatRupiah,
} from './utils/posLogic';

/**
 * Komponen Utama Aplikasi Kasir UMKM Pro.
 * - Tablet Landscape / Desktop (lg+): 2 kolom (65% Produk + 35% Keranjang).
 * - HP / Tablet Portrait (< lg): Katalog penuh + Bar Keranjang ringkas di bawah + Drawer Keranjang.
 */
export default function App() {
  const authToken = usePosStore((s) => s.authToken);
  const currentUser = usePosStore((s) => s.currentUser);
  const setAuthSession = usePosStore((s) => s.setAuthSession);
  const showAccountModal = usePosStore((s) => s.showAccountModal);
  const setShowAccountModal = usePosStore((s) => s.setShowAccountModal);

  const activeTab = usePosStore((s) => s.activeTab);
  const setActiveTab = usePosStore((s) => s.setActiveTab);
  const hasSeenOnboarding = usePosStore((s) => s.hasSeenOnboarding);
  const startOnboarding = usePosStore((s) => s.startOnboarding);
  const showQuickGuide = usePosStore((s) => s.showQuickGuide);
  const setShowQuickGuide = usePosStore((s) => s.setShowQuickGuide);
  const showAddMenuModal = usePosStore((s) => s.showAddMenuModal);
  const setShowAddMenuModal = usePosStore((s) => s.setShowAddMenuModal);
  const showStoreSettingsModal = usePosStore((s) => s.showStoreSettingsModal);
  const setShowStoreSettingsModal = usePosStore(
    (s) => s.setShowStoreSettingsModal
  );
  const storeSettings = usePosStore((s) => s.storeSettings);
  const clearLastCompletedOrder = usePosStore((s) => s.clearLastCompletedOrder);
  const pushToast = usePosStore((s) => s.pushToast);

  const cart = usePosStore((s) =>
    s.isTrainingMode ? s.trainingDraftCart : s.draftCart
  );
  const { total, itemCount } = calculateCartSummary(
    cart.items,
    cart.discount,
    storeSettings
  );

  // Aktifkan sinkronisasi real-time antar perangkat saat login
  usePosRealtimeSync();

  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [completedReceiptOrder, setCompletedReceiptOrder] =
    useState<Order | null>(null);

  // Tangani query param ?tab=... dari PWA shortcuts & onboarding pertama kali
  useEffect(() => {
    if (!authToken || !currentUser) return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (
      tabParam &&
      Object.values(ActiveTab).includes(tabParam as ActiveTab)
    ) {
      if (
        tabParam !== ActiveTab.REPORTS ||
        canAccessFinancialReports(currentUser.role)
      ) {
        setActiveTab(tabParam as ActiveTab);
      }
    }

    if (params.get('autostart') === '1') return;

    if (!hasSeenOnboarding) {
      const timer = setTimeout(() => {
        startOnboarding();
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [authToken, currentUser, hasSeenOnboarding, startOnboarding, setActiveTab]);

  const handleOpenPaymentFromMobile = () => {
    if (cart.items.length === 0) {
      pushToast(
        'error',
        'Oops! Keranjang masih kosong. Pilih produk dulu ya.'
      );
      return;
    }
    setIsMobileCartOpen(false);
    setIsPaymentOpen(true);
  };

  if (!authToken || !currentUser) {
    return (
      <>
        <OfflineIndicator />
        <LoginScreen
          onSuccess={(token, user, isFirstSetup) => {
            setAuthSession(token, user);
            
            // --- KODE YANG SUDAH DIPERBAIKI ---
            const displayLabel = user?.displayName || user?.username || 'Kasir';
            
            pushToast(
              'success',
              isFirstSetup
                ? `Akun Owner "${user?.username || displayLabel}" berhasil dibuat! Selamat berjualan.`
                : `Selamat datang kembali, ${displayLabel}!`
            );
          }}
        />
        <ToastFeedback />
      </>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#F5E6D3] text-[#3E2723]">
      {/* Indikator Offline PWA */}
      <OfflineIndicator />

      {/* Navigasi Atas (+ Navigasi Bawah otomatis di HP) */}
      <TopNavBar />

      {/* Konten Utama Berdasarkan Tab Aktif */}
      <main className="flex-1 min-h-0 overflow-hidden relative">
        {activeTab === ActiveTab.POS && (
          <div className="h-full p-3 sm:p-4 lg:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5">
            {/* Kiri ~65% pada Tablet Landscape (Penuh pada HP): Katalog Produk */}
            <div className="lg:col-span-8 h-full min-h-0">
              <MenuGrid />
            </div>

            {/* Kanan ~35% pada Tablet Landscape: Keranjang */}
            <div className="hidden lg:block lg:col-span-4 h-full min-h-0">
              <CartPanel onOpenPayment={() => setIsPaymentOpen(true)} />
            </div>
          </div>
        )}

        {activeTab === ActiveTab.MENU && <MenuManageView />}
        {activeTab === ActiveTab.ORDERS && <OrdersView />}
        {activeTab === ActiveTab.LOYALTY && <LoyaltyPromoView />}
        {activeTab === ActiveTab.SHIFT && <ShiftView />}
        {activeTab === ActiveTab.REPORTS && <ReportsView />}

        {/* Sticky Bar Keranjang Ringkas khusus HP & Tablet Portrait (< lg), muncul saat ada item */}
        {activeTab === ActiveTab.POS && itemCount > 0 && (
          <div
            data-tour="mobile-cart-bar"
            className="lg:hidden fixed bottom-[58px] left-0 right-0 z-30 px-3 pb-1.5 pointer-events-none no-print"
          >
            <div className="pointer-events-auto bg-[#FFFBF5] border-2 border-[#6F4E37] rounded-2xl p-1.5 shadow-xl flex items-center justify-between gap-2 animate-pop-in">
              <button
                type="button"
                onClick={() => setIsMobileCartOpen(true)}
                className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#F5E6D3]/75 hover:bg-[#F5E6D3] flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-[#6F4E37] shrink-0" />
                  <span className="font-display font-bold text-sm text-[#3E2723]">
                    {itemCount} Item
                  </span>
                </span>
                <span className="font-display font-extrabold text-sm text-[#6F4E37] font-mono-num">
                  {formatRupiah(total)}
                </span>
              </button>

              <button
                type="button"
                onClick={handleOpenPaymentFromMobile}
                className="min-h-[44px] px-4 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-display font-extrabold text-sm flex items-center gap-1.5 shadow-sm shrink-0 cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>BAYAR</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Drawer Keranjang Slide-Up khusus HP & Tablet Portrait */}
      {isMobileCartOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-[#3E2723]/65 flex flex-col justify-end p-2 pt-10 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Keranjang Belanja Mobile"
        >
          <div className="h-[84vh] w-full animate-pop-in">
            <CartPanel
              onCloseDrawer={() => setIsMobileCartOpen(false)}
              onOpenPayment={() => {
                setIsMobileCartOpen(false);
                setIsPaymentOpen(true);
              }}
            />
          </div>
        </div>
      )}

      {/* Modal Pembayaran (Tunai / QRIS / Kartu / Transfer / Voucher / Split Bill) */}
      <PaymentModal
        isOpen={isPaymentOpen}
        onClose={() => setIsPaymentOpen(false)}
        onPaymentSuccess={(order) => {
          setIsPaymentOpen(false);
          setCompletedReceiptOrder(order);
        }}
      />

      {/* Preview Struk Thermal 58mm & Kirim Digital */}
      <ReceiptModal
        order={completedReceiptOrder}
        onClose={() => {
          setCompletedReceiptOrder(null);
          clearLastCompletedOrder();
        }}
        onNewOrder={() => {
          setCompletedReceiptOrder(null);
          clearLastCompletedOrder();
        }}
      />

      {/* Modal Tambah Produk Cepat dari Kasir */}
      <ProductFormModal
        isOpen={showAddMenuModal}
        onClose={() => setShowAddMenuModal(false)}
      />

      {/* Modal Pengaturan Toko, Foto QRIS & Pajak */}
      <StoreSettingsModal
        isOpen={showStoreSettingsModal}
        onClose={() => setShowStoreSettingsModal(false)}
      />

      {/* Pengaturan Akun, PIN Keuangan & Kelola Staf */}
      <AccountSettingsModal
        isOpen={showAccountModal}
        onClose={() => setShowAccountModal(false)}
      />

      {/* Panduan Cepat & Bantuan Pemula */}
      <QuickGuideModal
        isOpen={showQuickGuide}
        onClose={() => setShowQuickGuide(false)}
      />

      {/* Tur Onboarding Interaktif */}
      <OnboardingTour />

      {/* Notifikasi Ramah Pengguna */}
      <ToastFeedback />
    </div>
  );
}
