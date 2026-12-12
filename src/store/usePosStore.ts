import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  CAFE_MENU,
  createSeedOrders,
  SEED_CUSTOMERS,
  SEED_PROMOS,
} from '../data/menuData';
import type { SharedPosSnapshot } from '../server/posDb';
import {
  ActiveTab,
  AdjustmentJournalEntry,
  AuditLogEntry,
  AuthUser,
  CartItem,
  CashDrawerEntry,
  Customer,
  DiscountConfig,
  DrinkSize,
  DrinkTemp,
  Order,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentSplit,
  Product,
  Promo,
  ReportVersion,
  ShiftRecord,
  StockMovement,
  StoreSettings,
  ToastMessage,
} from '../types/pos';
import { pushSharedPosState } from '../utils/authClient';
import {
  addFifoBatch,
  calculateCartItemPrice,
  calculateCartSummary,
  calculateLoyaltyPointsEarned,
  calculateShiftSummary,
  calculateShiftVariance,
  deductMenuStockWithFifo,
  DEFAULT_STORE_SETTINGS,
  evaluatePromoForCart,
  generateMonthlyInvoiceNumber,
  generateOrderNumber,
  isOwnerRole,
  isProductOrderable,
  sanitizeBankAccounts,
} from '../utils/posLogic';

interface DraftCartState {
  items: CartItem[];
  orderType: OrderType;
  customerLabel: string;
  customerId?: string;
  discount?: DiscountConfig | null;
  voucherCode?: string;
  promoId?: string;
  resumedFromOrderId?: string;
}

interface PosStoreState {
  // Sesi Login & Sesi Laporan Keuangan di memori (token tidak pernah disimpan ke localStorage)
  authToken: string | null;
  currentUser: AuthUser | null;
  financeToken: string | null;
  financeExpiresAt: number | null;
  showAccountModal: boolean;
  clientId: string;
  syncVersion: number;

  // Navigasi & UI state
  activeTab: ActiveTab;
  isTrainingMode: boolean;
  hasSeenOnboarding: boolean;
  showOnboarding: boolean;
  onboardingStep: number;
  showQuickGuide: boolean;
  showAddMenuModal: boolean;
  showStoreSettingsModal: boolean;
  toasts: ToastMessage[];
  lastCompletedOrder: Order | null;

  // Pengaturan Toko, Pajak & Struk
  storeSettings: StoreSettings;

  // Data Asli (Live Store Operations + Tersinkron Server)
  menuItems: Product[];
  stockMovements: StockMovement[];
  draftCart: DraftCartState;
  orders: Order[];
  heldOrders: Order[];
  customers: Customer[];
  promos: Promo[];
  activeShift: ShiftRecord | null;
  shiftHistory: ShiftRecord[];
  cashEntries: CashDrawerEntry[];
  adjustmentJournals: AdjustmentJournalEntry[];
  reportVersions: ReportVersion[];
  auditLogs: AuditLogEntry[];
  orderSequence: number;
  invoiceSequence: number;
  invoiceMonthKey: string;

  // Data Mode Latihan (Terisolasi)
  trainingMenuItems: Product[];
  trainingStockMovements: StockMovement[];
  trainingDraftCart: DraftCartState;
  trainingOrders: Order[];
  trainingHeldOrders: Order[];
  trainingCustomers: Customer[];
  trainingPromos: Promo[];
  trainingActiveShift: ShiftRecord | null;
  trainingShiftHistory: ShiftRecord[];
  trainingCashEntries: CashDrawerEntry[];
  trainingOrderSequence: number;

  // Actions Autentikasi, Sesi Keuangan & Sinkronisasi
  setAuthSession: (token: string, user: AuthUser) => void;
  setFinanceSession: (financeToken: string, expiresInMs: number) => void;
  clearFinanceSession: () => void;
  logout: () => void;
  setShowAccountModal: (open: boolean) => void;
  syncFromServerSnapshot: (snapshot: SharedPosSnapshot) => void;
  setReportVersions: (versions: ReportVersion[]) => void;
  setAuditLogs: (logs: AuditLogEntry[]) => void;

  // Actions Navigasi & Bantuan
  setActiveTab: (tab: ActiveTab) => void;
  setShowAddMenuModal: (open: boolean) => void;
  setShowStoreSettingsModal: (open: boolean) => void;
  toggleTrainingMode: () => void;
  resetTrainingData: () => void;
  startOnboarding: () => void;
  nextOnboardingStep: () => void;
  prevOnboardingStep: () => void;
  skipOnboarding: () => void;
  setShowQuickGuide: (open: boolean) => void;
  pushToast: (type: ToastMessage['type'], message: string) => void;
  dismissToast: (id: string) => void;
  clearLastCompletedOrder: () => void;

  // Actions Pengaturan Toko
  updateStoreSettings: (patch: Partial<StoreSettings>) => void;

  // Actions Manajemen Menu & Stok FIFO
  addProduct: (input: Omit<Product, 'id'>) => Product;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  toggleProductAvailability: (id: string) => void;
  deleteProduct: (id: string) => void;
  resetMenuCatalog: () => void;
  restockProductFifo: (
    productId: string,
    qty: number,
    unitCost: number,
    note?: string
  ) => void;
  adjustProductStockWithAuth: (
    productId: string,
    newStock: number,
    reason: string,
    authorizedBy: string
  ) => void;
  importProductsFromCsv: (items: Array<Omit<Product, 'id'>>) => number;

  // Actions Keranjang, Membership & Promo
  setOrderType: (type: OrderType) => void;
  setCustomerLabel: (label: string) => void;
  setCartCustomer: (customerId: string | undefined) => void;
  setCartDiscount: (discount: DiscountConfig | null, voucherCode?: string) => void;
  applyCartPromo: (promo: Promo) => boolean;
  addToCart: (
    product: Product,
    options?: {
      size?: DrinkSize;
      temp?: DrinkTemp;
      notes?: string;
      extraShot?: boolean;
      quantity?: number;
    }
  ) => void;
  updateItemQuantity: (cartItemId: string, delta: number) => void;
  updateItemNotes: (cartItemId: string, notes: string) => void;
  removeCartItem: (cartItemId: string) => void;
  clearCart: () => void;

  // Actions Pelanggan & Promo
  addCustomer: (input: { name: string; phone: string }) => Customer;
  redeemCustomerPoints: (customerId: string, pointsToRedeem: number) => boolean;
  addPromo: (input: Omit<Promo, 'id' | 'createdAt'>) => Promo;
  togglePromo: (promoId: string) => void;
  deletePromo: (promoId: string) => void;

  // Actions Pesanan (Bayar, Split Bill, Hold, Resume, Void, Refund)
  completePayment: (params: {
    paymentMethod: PaymentMethod;
    cashReceived?: number;
    paymentSplits?: PaymentSplit[];
  }) => Order | null;
  holdCurrentOrder: () => Order | null;
  resumeHeldOrder: (orderId: string) => void;
  voidOrder: (orderId: string, reason?: string, authorizedBy?: string) => void;
  refundOrderWithAuth: (
    orderId: string,
    reason: string,
    authorizedBy: string
  ) => void;
  voidCurrentCart: (reason?: string) => void;

  // Actions Shift, Kas Laci & Jurnal Penyesuaian
  openShift: (cashierName: string, openingCash: number) => void;
  addCashDrawerEntry: (
    type: 'IN' | 'OUT',
    amount: number,
    note: string
  ) => CashDrawerEntry | null;
  closeShift: (actualCash: number, notes?: string) => ShiftRecord | null;
  addAdjustmentJournalWithAuth: (params: {
    type: AdjustmentJournalEntry['type'];
    amount: number;
    reason: string;
    authorizedBy: string;
  }) => void;
}

const getCurrentMonthKey = (): string => {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const initialDraftCart = (): DraftCartState => ({
  items: [],
  orderType: OrderType.DINE_IN,
  customerLabel: 'Meja 01',
  discount: null,
});

const createDefaultMenu = (): Product[] =>
  CAFE_MENU.map((item) => ({
    ...item,
    isAvailable: item.isAvailable ?? true,
  }));

function syncLiveToServer(
  state: PosStoreState,
  patch: Partial<SharedPosSnapshot>,
  audit?: {
    action: string;
    tableName: string;
    recordId: string;
    oldValue?: string;
    newValue?: string;
  }
) {
  if (!state.authToken || state.isTrainingMode) return;
  pushSharedPosState(state.authToken, {
    patch,
    clientId: state.clientId,
    audit,
  }).catch(() => {
    // Tetap aman secara offline di localStorage jika server sementara terputus
  });
}

export const usePosStore = create<PosStoreState>()(
  persist(
    (set, get) => ({
      authToken: null,
      currentUser: null,
      financeToken: null,
      financeExpiresAt: null,
      showAccountModal: false,
      clientId: `cli-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      syncVersion: 1,

      activeTab: ActiveTab.POS,
      isTrainingMode: false,
      hasSeenOnboarding: false,
      showOnboarding: false,
      onboardingStep: 0,
      showQuickGuide: false,
      showAddMenuModal: false,
      showStoreSettingsModal: false,
      toasts: [],
      lastCompletedOrder: null,

      storeSettings: { ...DEFAULT_STORE_SETTINGS },

      menuItems: createDefaultMenu(),
      stockMovements: [],
      draftCart: initialDraftCart(),
      orders: createSeedOrders(),
      heldOrders: [],
      customers: SEED_CUSTOMERS,
      promos: SEED_PROMOS,
      activeShift: null,
      shiftHistory: [],
      cashEntries: [],
      adjustmentJournals: [],
      reportVersions: [],
      auditLogs: [],
      orderSequence: 1,
      invoiceSequence: 1,
      invoiceMonthKey: getCurrentMonthKey(),

      trainingMenuItems: createDefaultMenu(),
      trainingStockMovements: [],
      trainingDraftCart: initialDraftCart(),
      trainingOrders: createSeedOrders(),
      trainingHeldOrders: [],
      trainingCustomers: SEED_CUSTOMERS,
      trainingPromos: SEED_PROMOS,
      trainingActiveShift: null,
      trainingShiftHistory: [],
      trainingCashEntries: [],
      trainingOrderSequence: 1,

      // --- INI BAGIAN YANG DIPERBAIKI ---
      setAuthSession: (token, user) => {
        const safeUser = user
          ? {
              ...user,
              username: user?.username || 'kasir',
              displayName: user?.displayName || user?.username || 'Kasir',
            }
          : null;
        set({
          authToken: token,
          currentUser: safeUser,
        });
      },
      // ----------------------------------

      setFinanceSession: (financeToken, expiresInMs) => {
        set({
          financeToken,
          financeExpiresAt: Date.now() + expiresInMs,
        });
      },

      clearFinanceSession: () => {
        set({
          financeToken: null,
          financeExpiresAt: null,
        });
      },

      logout: () => {
        // Hapus cache dinamis Service Worker saat logout sesuai kebijakan keamanan PWA
        if (typeof caches !== 'undefined') {
          caches.keys().then((keys) => {
            keys.forEach((k) => {
              if (!k.includes('workbox-precache')) {
                void caches.delete(k);
              }
            });
          });
        }
        set({
          authToken: null,
          currentUser: null,
          financeToken: null,
          financeExpiresAt: null,
          showAccountModal: false,
          activeTab: ActiveTab.POS,
        });
        get().pushToast('info', 'Kamu telah keluar dari sesi kasir.');
      },

      setShowAccountModal: (open) => set({ showAccountModal: open }),

      syncFromServerSnapshot: (snapshot) => {
        set((state) => ({
          syncVersion: snapshot.syncVersion ?? state.syncVersion,
          storeSettings: snapshot.storeSettings ?? state.storeSettings,
          menuItems: snapshot.menuItems ?? state.menuItems,
          stockMovements: snapshot.stockMovements ?? state.stockMovements,
          orders: snapshot.orders ?? state.orders,
          heldOrders: snapshot.heldOrders ?? state.heldOrders,
          customers: snapshot.customers ?? state.customers,
          promos: snapshot.promos ?? state.promos,
          activeShift: snapshot.activeShift ?? state.activeShift,
          shiftHistory: snapshot.shiftHistory ?? state.shiftHistory,
          cashEntries: snapshot.cashEntries ?? state.cashEntries,
          adjustmentJournals:
            snapshot.adjustmentJournals ?? state.adjustmentJournals,
          reportVersions: snapshot.reportVersions ?? state.reportVersions,
          auditLogs: snapshot.auditLogs ?? state.auditLogs,
          orderSequence: snapshot.orderSequence ?? state.orderSequence,
          invoiceSequence: snapshot.invoiceSequence ?? state.invoiceSequence,
          invoiceMonthKey: snapshot.invoiceMonthKey ?? state.invoiceMonthKey,
        }));
      },

      setReportVersions: (versions) => set({ reportVersions: versions }),
      setAuditLogs: (logs) => set({ auditLogs: logs }),

      setActiveTab: (tab) => set({ activeTab: tab }),
      setShowAddMenuModal: (open) => set({ showAddMenuModal: open }),
      setShowStoreSettingsModal: (open) => set({ showStoreSettingsModal: open }),

      toggleTrainingMode: () => {
        const next = !get().isTrainingMode;
        set({ isTrainingMode: next });
        get().pushToast(
          next ? 'warning' : 'info',
          next
            ? 'Mode Latihan AKTIF! Transaksi latihan terpisah dari data toko.'
            : 'Kembali ke Mode Kasir Asli. Sinkronisasi real-time aktif.'
        );
      },

      resetTrainingData: () => {
        set({
          trainingMenuItems: createDefaultMenu(),
          trainingStockMovements: [],
          trainingDraftCart: initialDraftCart(),
          trainingOrders: createSeedOrders(),
          trainingHeldOrders: [],
          trainingCustomers: SEED_CUSTOMERS,
          trainingPromos: SEED_PROMOS,
          trainingActiveShift: null,
          trainingShiftHistory: [],
          trainingCashEntries: [],
          trainingOrderSequence: 1,
        });
        get().pushToast('info', 'Data Mode Latihan berhasil direset ke awal.');
      },

      startOnboarding: () =>
        set({
          activeTab: ActiveTab.POS,
          showOnboarding: true,
          onboardingStep: 0,
          showQuickGuide: false,
        }),

      nextOnboardingStep: () => {
        const current = get().onboardingStep;
        if (current >= 4) {
          set({
            showOnboarding: false,
            hasSeenOnboarding: true,
            onboardingStep: 0,
          });
          get().pushToast('success', 'Selamat! Kasir siap melayani pelanggan.');
        } else {
          set({ onboardingStep: current + 1 });
        }
      },

      prevOnboardingStep: () => {
        const current = get().onboardingStep;
        if (current > 0) set({ onboardingStep: current - 1 });
      },

      skipOnboarding: () =>
        set({
          showOnboarding: false,
          hasSeenOnboarding: true,
          onboardingStep: 0,
        }),

      setShowQuickGuide: (open) => set({ showQuickGuide: open }),

      pushToast: (type, message) => {
        const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        set({ toasts: [{ id, type, message }] });
        setTimeout(() => {
          get().dismissToast(id);
        }, 2800);
      },

      dismissToast: (id) =>
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        })),

      clearLastCompletedOrder: () => set({ lastCompletedOrder: null }),

      updateStoreSettings: (patch) => {
        const state = get();
        const isOwner = isOwnerRole(state.currentUser?.role);
        const safePatch: Partial<StoreSettings> = { ...patch };
        let bankUpdated = false;

        if ('bankAccounts' in safePatch) {
          if (!isOwner) {
            delete safePatch.bankAccounts;
            state.pushToast(
              'warning',
              'Hanya akun Owner yang dapat mengubah data rekening bank toko.'
            );
          } else {
            safePatch.bankAccounts = sanitizeBankAccounts(safePatch.bankAccounts);
            bankUpdated = true;
          }
        }

        const nextSettings = { ...state.storeSettings, ...safePatch };
        set({ storeSettings: nextSettings });
        syncLiveToServer(
          get(),
          { storeSettings: nextSettings },
          bankUpdated
            ? {
                action: 'UPDATE_BANK_ACCOUNTS',
                tableName: 'store_settings',
                recordId: 'bank_accounts',
                newValue: `${nextSettings.bankAccounts?.length ?? 0} rekening aktif`,
              }
            : undefined
        );
        if (!('bankAccounts' in patch) || isOwner) {
          get().pushToast('success', 'Pengaturan toko & struk berhasil disimpan.');
        }
      },

      addProduct: (input) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const menuKey = isTrain ? 'trainingMenuItems' : 'menuItems';
        const prodId = `menu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const initialStock = typeof input.stock === 'number' ? input.stock : undefined;
        const batches =
          initialStock && initialStock > 0
            ? input.stockBatches?.length
              ? input.stockBatches.map((b) => ({ ...b, productId: prodId }))
              : [
                  {
                    id: `batch-${prodId}-1`,
                    productId: prodId,
                    qtyRemaining: initialStock,
                    unitCost: input.buyPrice ?? 0,
                    batchDate: new Date().toISOString(),
                    note: 'Stok Awal',
                  },
                ]
            : [];

        const newProduct: Product = {
          ...input,
          id: prodId,
          sku: input.sku || `SKU-${Date.now().toString().slice(-5)}`,
          buyPrice: input.buyPrice ?? Math.round(input.price * 0.5),
          isAvailable: input.isAvailable ?? true,
          minStockAlert: input.minStockAlert ?? 5,
          stockBatches: batches,
        };

        const nextMenu = [newProduct, ...state[menuKey]];
        set({ [menuKey]: nextMenu } as Partial<PosStoreState>);

        if (!isTrain) {
          syncLiveToServer(get(), { menuItems: nextMenu }, {
            action: 'CREATE_PRODUCT',
            tableName: 'products',
            recordId: newProduct.id,
            newValue: `${newProduct.name} (${newProduct.sku})`,
          });
        }
        state.pushToast('success', `Produk "${newProduct.name}" ditambahkan!`);
        return newProduct;
      },

      updateProduct: (id, patch) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const menuKey = isTrain ? 'trainingMenuItems' : 'menuItems';
        const nextMenu = state[menuKey].map((item) =>
          item.id === id ? { ...item, ...patch } : item
        );
        set({ [menuKey]: nextMenu } as Partial<PosStoreState>);
        if (!isTrain) {
          syncLiveToServer(get(), { menuItems: nextMenu }, {
            action: 'UPDATE_PRODUCT',
            tableName: 'products',
            recordId: id,
            newValue: patch.name || 'Update produk',
          });
        }
        state.pushToast('success', 'Perubahan produk berhasil disimpan.');
      },

      toggleProductAvailability: (id) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const menuKey = isTrain ? 'trainingMenuItems' : 'menuItems';
        const target = state[menuKey].find((m) => m.id === id);
        if (!target) return;

        const currentlyAvailable = isProductOrderable(target);
        const nextAvailable = !currentlyAvailable;
        const nextStock =
          nextAvailable && typeof target.stock === 'number' && target.stock <= 0
            ? 10
            : target.stock;

        const nextMenu = state[menuKey].map((item) =>
          item.id === id
            ? { ...item, isAvailable: nextAvailable, stock: nextStock }
            : item
        );
        set({ [menuKey]: nextMenu } as Partial<PosStoreState>);
        if (!isTrain) {
          syncLiveToServer(get(), { menuItems: nextMenu });
        }
        state.pushToast(
          nextAvailable ? 'success' : 'warning',
          nextAvailable
            ? `${target.name} ditandai Tersedia kembali.`
            : `${target.name} ditandai Habis sementara.`
        );
      },

      deleteProduct: (id) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const menuKey = isTrain ? 'trainingMenuItems' : 'menuItems';
        const target = state[menuKey].find((m) => m.id === id);
        const nextMenu = state[menuKey].filter((item) => item.id !== id);
        set({ [menuKey]: nextMenu } as Partial<PosStoreState>);
        if (!isTrain) {
          syncLiveToServer(get(), { menuItems: nextMenu }, {
            action: 'DELETE_PRODUCT',
            tableName: 'products',
            recordId: id,
            oldValue: target?.name,
          });
        }
        if (target) {
          state.pushToast('info', `Produk "${target.name}" telah dihapus.`);
        }
      },

      resetMenuCatalog: () => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const menuKey = isTrain ? 'trainingMenuItems' : 'menuItems';
        const nextMenu = createDefaultMenu();
        set({ [menuKey]: nextMenu } as Partial<PosStoreState>);
        if (!isTrain) {
          syncLiveToServer(get(), { menuItems: nextMenu });
        }
        state.pushToast('info', 'Katalog produk dikembalikan ke data awal.');
      },

      restockProductFifo: (productId, qty, unitCost, note) => {
        const state = get();
        if (qty <= 0) return;
        const isTrain = state.isTrainingMode;
        const menuKey = isTrain ? 'trainingMenuItems' : 'menuItems';
        const movKey = isTrain ? 'trainingStockMovements' : 'stockMovements';
        const target = state[menuKey].find((p) => p.id === productId);
        if (!target) return;

        const now = new Date().toISOString();
        const batch = {
          id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          productId,
          qtyRemaining: qty,
          unitCost: Math.max(0, unitCost),
          batchDate: now,
          note: note?.trim() || 'Restock FIFO',
        };

        const nextMenu = state[menuKey].map((item) => {
          if (item.id !== productId) return item;
          const nextStock = (item.stock ?? 0) + qty;
          return {
            ...item,
            stock: nextStock,
            isAvailable: nextStock > 0 ? true : item.isAvailable,
            buyPrice: unitCost > 0 ? unitCost : item.buyPrice,
            stockBatches: addFifoBatch(item.stockBatches, batch),
          };
        });

        const movement: StockMovement = {
          id: `mov-${Date.now()}`,
          productId,
          productName: target.name,
          sku: target.sku,
          qty,
          type: 'IN',
          unitCost,
          batchDate: now,
          reason: note?.trim() || 'Restock barang masuk',
          actorName: state.currentUser?.displayName || 'Manajer',
          createdAt: now,
        };

        const nextMovs = [movement, ...state[movKey]].slice(0, 300);
        set({
          [menuKey]: nextMenu,
          [movKey]: nextMovs,
        } as Partial<PosStoreState>);

        if (!isTrain) {
          syncLiveToServer(
            get(),
            { menuItems: nextMenu, stockMovements: nextMovs },
            {
              action: 'RESTOCK_FIFO',
              tableName: 'stock_movements',
              recordId: productId,
              newValue: `+${qty} ${target.name} @Rp${unitCost}`,
            }
          );
        }
        state.pushToast(
          'success',
          `Stok "${target.name}" ditambah +${qty} (Batch FIFO tercatat).`
        );
      },

      adjustProductStockWithAuth: (productId, newStock, reason, authorizedBy) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const menuKey = isTrain ? 'trainingMenuItems' : 'menuItems';
        const movKey = isTrain ? 'trainingStockMovements' : 'stockMovements';
        const target = state[menuKey].find((p) => p.id === productId);
        if (!target) return;

        const oldStock = target.stock ?? 0;
        const diff = newStock - oldStock;
        const now = new Date().toISOString();

        const nextMenu = state[menuKey].map((item) => {
          if (item.id !== productId) return item;
          let batches = item.stockBatches ? [...item.stockBatches] : [];
          if (diff > 0) {
            batches = addFifoBatch(batches, {
              id: `batch-adj-${Date.now()}`,
              productId,
              qtyRemaining: diff,
              unitCost: item.buyPrice,
              batchDate: now,
              note: `Koreksi: ${reason}`,
            });
          } else if (diff < 0 && batches.length > 0) {
            let rem = Math.abs(diff);
            for (const b of batches) {
              if (rem <= 0) break;
              const take = Math.min(b.qtyRemaining, rem);
              b.qtyRemaining -= take;
              rem -= take;
            }
            batches = batches.filter((b) => b.qtyRemaining > 0);
          }
          return {
            ...item,
            stock: Math.max(0, newStock),
            isAvailable: newStock > 0,
            stockBatches: batches,
          };
        });

        const movement: StockMovement = {
          id: `mov-adj-${Date.now()}`,
          productId,
          productName: target.name,
          sku: target.sku,
          qty: diff,
          type: 'ADJUSTMENT',
          unitCost: target.buyPrice,
          batchDate: now,
          reason: `${reason} (Disetujui: ${authorizedBy})`,
          actorName: state.currentUser?.displayName || 'Kasir',
          createdAt: now,
        };
        const nextMovs = [movement, ...state[movKey]].slice(0, 300);

        set({
          [menuKey]: nextMenu,
          [movKey]: nextMovs,
        } as Partial<PosStoreState>);

        if (!isTrain) {
          syncLiveToServer(
            get(),
            { menuItems: nextMenu, stockMovements: nextMovs },
            {
              action: 'STOCK_ADJUSTMENT',
              tableName: 'products',
              recordId: productId,
              oldValue: String(oldStock),
              newValue: `${newStock} (${reason} · Auth: ${authorizedBy})`,
            }
          );
        }
        state.pushToast(
          'info',
          `Stok "${target.name}" dikoreksi dari ${oldStock} ke ${newStock}.`
        );
      },

      importProductsFromCsv: (items) => {
        if (items.length === 0) return 0;
        const state = get();
        const isTrain = state.isTrainingMode;
        const menuKey = isTrain ? 'trainingMenuItems' : 'menuItems';

        const created: Product[] = items.map((item, i) => {
          const id = `menu-csv-${Date.now()}-${i}`;
          return {
            ...item,
            id,
            stockBatches: (item.stockBatches ?? []).map((b) => ({
              ...b,
              productId: id,
            })),
          };
        });

        const nextMenu = [...created, ...state[menuKey]];
        set({ [menuKey]: nextMenu } as Partial<PosStoreState>);
        if (!isTrain) {
          syncLiveToServer(get(), { menuItems: nextMenu }, {
            action: 'IMPORT_PRODUCTS_CSV',
            tableName: 'products',
            recordId: `${created.length}_items`,
            newValue: `Impor ${created.length} produk via CSV`,
          });
        }
        state.pushToast(
          'success',
          `${created.length} produk berhasil diimpor dari file CSV!`
        );
        return created.length;
      },

      setOrderType: (orderType) => {
        const key = get().isTrainingMode ? 'trainingDraftCart' : 'draftCart';
        const current = get()[key];
        const defaultLabel =
          orderType === OrderType.DINE_IN ? 'Meja 01' : 'Pelanggan';
        const shouldResetLabel =
          current.customerLabel === 'Meja 01' ||
          current.customerLabel === 'Pelanggan' ||
          current.customerLabel.trim() === '';
        set({
          [key]: {
            ...current,
            orderType,
            customerLabel: shouldResetLabel
              ? defaultLabel
              : current.customerLabel,
          },
        } as Partial<PosStoreState>);
      },

      setCustomerLabel: (customerLabel) => {
        const key = get().isTrainingMode ? 'trainingDraftCart' : 'draftCart';
        const current = get()[key];
        set({
          [key]: { ...current, customerLabel },
        } as Partial<PosStoreState>);
      },

      setCartCustomer: (customerId) => {
        const state = get();
        const key = state.isTrainingMode ? 'trainingDraftCart' : 'draftCart';
        const custKey = state.isTrainingMode
          ? 'trainingCustomers'
          : 'customers';
        const current = state[key];
        const customer = state[custKey].find((c) => c.id === customerId);
        set({
          [key]: {
            ...current,
            customerId,
            customerLabel: customer
              ? customer.name
              : current.orderType === OrderType.DINE_IN
                ? 'Meja 01'
                : 'Pelanggan',
          },
        } as Partial<PosStoreState>);
        if (customer) {
          state.pushToast(
            'success',
            `Member ${customer.name} (${customer.points} poin) dipilih.`
          );
        }
      },

      setCartDiscount: (discount, voucherCode) => {
        const state = get();
        const key = state.isTrainingMode ? 'trainingDraftCart' : 'draftCart';
        const current = state[key];
        set({
          [key]: { ...current, discount, voucherCode },
        } as Partial<PosStoreState>);
        if (discount && discount.value > 0) {
          state.pushToast(
            'success',
            `Diskon ${discount.label || (discount.type === 'PERCENT' ? `${discount.value}%` : `Rp ${discount.value.toLocaleString('id-ID')}`)} diterapkan.`
          );
        }
      },

      applyCartPromo: (promo) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const cartKey = isTrain ? 'trainingDraftCart' : 'draftCart';
        const menuKey = isTrain ? 'trainingMenuItems' : 'menuItems';
        const cart = state[cartKey];

        const evalResult = evaluatePromoForCart(
          promo,
          cart.items,
          state[menuKey]
        );
        if (!evalResult.eligible) {
          state.pushToast(
            'warning',
            evalResult.reason || 'Syarat promo belum terpenuhi.'
          );
          return false;
        }

        if (evalResult.discount) {
          set({
            [cartKey]: {
              ...cart,
              discount: evalResult.discount,
              promoId: promo.id,
            },
          } as Partial<PosStoreState>);
          state.pushToast('success', `Promo "${promo.name}" aktif di keranjang!`);
          return true;
        }

        if (evalResult.bonusProduct) {
          const { product, unitPrice, label } = evalResult.bonusProduct;
          const bonusItem: CartItem = {
            cartItemId: `promo-${promo.id}-${product.id}-${Date.now()}`,
            productId: product.id,
            sku: product.sku,
            name: `${product.name} [${label}]`,
            category: product.category,
            basePrice: product.price,
            unitPrice,
            quantity: 1,
            isPromoFree: unitPrice === 0,
            promoLabel: promo.name,
          };
          set({
            [cartKey]: {
              ...cart,
              items: [...cart.items, bonusItem],
              promoId: promo.id,
            },
          } as Partial<PosStoreState>);
          state.pushToast('success', `${label} ditambahkan ke keranjang!`);
          return true;
        }

        return false;
      },

      addToCart: (product, options) => {
        const state = get();
        const key = state.isTrainingMode ? 'trainingDraftCart' : 'draftCart';
        const cart = state[key];

        if (!isProductOrderable(product)) {
          state.pushToast(
            'error',
            `Maaf, "${product.name}" sedang habis. Atur stoknya di tab Produk.`
          );
          return;
        }

        const requestedQty = Math.max(1, Math.floor(options?.quantity ?? 1));
        let qtyToAdd = requestedQty;

        if (typeof product.stock === 'number') {
          const inCartCount = cart.items
            .filter((i) => i.productId === product.id)
            .reduce((s, i) => s + i.quantity, 0);
          const remainingStock = product.stock - inCartCount;
          if (remainingStock <= 0) {
            state.pushToast(
              'warning',
              `Stok "${product.name}" hanya tersedia ${product.stock} unit.`
            );
            return;
          }
          if (qtyToAdd > remainingStock) {
            qtyToAdd = remainingStock;
            state.pushToast(
              'warning',
              `Jumlah disesuaikan ke ${qtyToAdd} unit sesuai sisa stok "${product.name}".`
            );
          }
        }

        const size = product.hasVariants
          ? options?.size ?? DrinkSize.REGULAR
          : undefined;
        const temp = product.hasVariants
          ? options?.temp ?? product.availableTemps?.[0] ?? DrinkTemp.ICE
          : undefined;
        const extraShot = product.hasVariants ? Boolean(options?.extraShot) : false;
        const notes = (options?.notes || '').trim();

        const unitPrice = calculateCartItemPrice(product.price, size, extraShot);
        const signature = `${product.id}__${size ?? ''}__${temp ?? ''}__${extraShot ? 'xs' : 'no'}__${notes.toLowerCase()}`;

        const existingIndex = cart.items.findIndex(
          (i) => i.cartItemId === signature
        );

        let nextItems: CartItem[];
        if (existingIndex >= 0) {
          nextItems = cart.items.map((item, idx) =>
            idx === existingIndex
              ? { ...item, quantity: item.quantity + qtyToAdd }
              : item
          );
        } else {
          nextItems = [
            ...cart.items,
            {
              cartItemId: signature,
              productId: product.id,
              sku: product.sku,
              name: product.name,
              category: product.category,
              basePrice: product.price,
              unitPrice,
              quantity: qtyToAdd,
              size,
              temp,
              notes: notes || undefined,
              extraShot,
            },
          ];
        }

        set({
          [key]: { ...cart, items: nextItems },
        } as Partial<PosStoreState>);

        const variantInfo = [size, temp].filter(Boolean).join(' · ');
        state.pushToast(
          'success',
          `${qtyToAdd}x ${product.name}${variantInfo ? ` (${variantInfo})` : ''} masuk keranjang`
        );
      },

      updateItemQuantity: (cartItemId, delta) => {
        const state = get();
        const key = state.isTrainingMode ? 'trainingDraftCart' : 'draftCart';
        const menuKey = state.isTrainingMode ? 'trainingMenuItems' : 'menuItems';
        const cart = state[key];

        if (delta > 0) {
          const targetItem = cart.items.find((i) => i.cartItemId === cartItemId);
          if (targetItem) {
            const prod = state[menuKey].find(
              (m) => m.id === targetItem.productId
            );
            if (prod && typeof prod.stock === 'number') {
              const totalInCart = cart.items
                .filter((i) => i.productId === prod.id)
                .reduce((s, i) => s + i.quantity, 0);
              if (totalInCart >= prod.stock) {
                state.pushToast(
                  'warning',
                  `Stok "${prod.name}" hanya tersedia ${prod.stock} unit.`
                );
                return;
              }
            }
          }
        }

        const nextItems = cart.items
          .map((item) =>
            item.cartItemId === cartItemId
              ? { ...item, quantity: item.quantity + delta }
              : item
          )
          .filter((item) => item.quantity > 0);

        set({
          [key]: { ...cart, items: nextItems },
        } as Partial<PosStoreState>);
      },

      updateItemNotes: (cartItemId, notes) => {
        const key = get().isTrainingMode ? 'trainingDraftCart' : 'draftCart';
        const cart = get()[key];
        const nextItems = cart.items.map((item) =>
          item.cartItemId === cartItemId
            ? { ...item, notes: notes.trim() || undefined }
            : item
        );
        set({
          [key]: { ...cart, items: nextItems },
        } as Partial<PosStoreState>);
      },

      removeCartItem: (cartItemId) => {
        const key = get().isTrainingMode ? 'trainingDraftCart' : 'draftCart';
        const cart = get()[key];
        set({
          [key]: {
            ...cart,
            items: cart.items.filter((i) => i.cartItemId !== cartItemId),
          },
        } as Partial<PosStoreState>);
      },

      clearCart: () => {
        const key = get().isTrainingMode ? 'trainingDraftCart' : 'draftCart';
        set({ [key]: initialDraftCart() } as Partial<PosStoreState>);
      },

      addCustomer: ({ name, phone }) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const custKey = isTrain ? 'trainingCustomers' : 'customers';
        const newCust: Customer = {
          id: `cust-${Date.now()}`,
          name: name.trim(),
          phone: phone.trim(),
          points: 0,
          totalSpent: 0,
          visitCount: 0,
          vouchers: [],
          createdAt: new Date().toISOString(),
        };
        const nextCusts = [newCust, ...state[custKey]];
        set({ [custKey]: nextCusts } as Partial<PosStoreState>);
        if (!isTrain) {
          syncLiveToServer(get(), { customers: nextCusts });
        }
        state.pushToast('success', `Member "${newCust.name}" berhasil didaftarkan!`);
        return newCust;
      },

      redeemCustomerPoints: (customerId, pointsToRedeem) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const custKey = isTrain ? 'trainingCustomers' : 'customers';
        const target = state[custKey].find((c) => c.id === customerId);
        if (!target || target.points < pointsToRedeem || pointsToRedeem < 10) {
          state.pushToast('error', 'Poin pelanggan belum mencukupi (minimal 10 poin).');
          return false;
        }

        const voucherDiscount = pointsToRedeem * 500; // 1 poin = Rp 500
        const code = `VCR-${target.name.slice(0, 4).toUpperCase().replace(/\s/g, 'X')}-${Date.now().toString().slice(-4)}`;
        const nextCusts = state[custKey].map((c) =>
          c.id === customerId
            ? {
                ...c,
                points: c.points - pointsToRedeem,
                vouchers: [
                  {
                    code,
                    discountAmount: voucherDiscount,
                    minSpend: voucherDiscount * 2,
                    redeemedAt: new Date().toISOString(),
                    isUsed: false,
                  },
                  ...c.vouchers,
                ],
              }
            : c
        );
        set({ [custKey]: nextCusts } as Partial<PosStoreState>);
        if (!isTrain) {
          syncLiveToServer(get(), { customers: nextCusts });
        }
        state.pushToast(
          'success',
          `Voucher ${code} senilai Rp ${voucherDiscount.toLocaleString('id-ID')} berhasil dibuat!`
        );
        return true;
      },

      addPromo: (input) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const promoKey = isTrain ? 'trainingPromos' : 'promos';
        const promo: Promo = {
          ...input,
          id: `promo-${Date.now()}`,
          createdAt: new Date().toISOString(),
        };
        const nextPromos = [promo, ...state[promoKey]];
        set({ [promoKey]: nextPromos } as Partial<PosStoreState>);
        if (!isTrain) {
          syncLiveToServer(get(), { promos: nextPromos });
        }
        state.pushToast('success', `Promo "${promo.name}" berhasil ditambahkan!`);
        return promo;
      },

      togglePromo: (promoId) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const promoKey = isTrain ? 'trainingPromos' : 'promos';
        const nextPromos = state[promoKey].map((p) =>
          p.id === promoId ? { ...p, isActive: !p.isActive } : p
        );
        set({ [promoKey]: nextPromos } as Partial<PosStoreState>);
        if (!isTrain) {
          syncLiveToServer(get(), { promos: nextPromos });
        }
      },

      deletePromo: (promoId) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const promoKey = isTrain ? 'trainingPromos' : 'promos';
        const nextPromos = state[promoKey].filter((p) => p.id !== promoId);
        set({ [promoKey]: nextPromos } as Partial<PosStoreState>);
        if (!isTrain) {
          syncLiveToServer(get(), { promos: nextPromos });
        }
      },

      completePayment: ({ paymentMethod, cashReceived, paymentSplits }) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const cartKey = isTrain ? 'trainingDraftCart' : 'draftCart';
        const ordersKey = isTrain ? 'trainingOrders' : 'orders';
        const heldKey = isTrain ? 'trainingHeldOrders' : 'heldOrders';
        const seqKey = isTrain ? 'trainingOrderSequence' : 'orderSequence';
        const shiftKey = isTrain ? 'trainingActiveShift' : 'activeShift';
        const menuKey = isTrain ? 'trainingMenuItems' : 'menuItems';
        const movKey = isTrain ? 'trainingStockMovements' : 'stockMovements';
        const custKey = isTrain ? 'trainingCustomers' : 'customers';

        const cart = state[cartKey];
        if (cart.items.length === 0) {
          state.pushToast('error', 'Oops! Keranjang masih kosong.');
          return null;
        }

        const {
          subtotal,
          discountAmount,
          serviceChargeAmount,
          taxAmount,
          total,
        } = calculateCartSummary(cart.items, cart.discount, state.storeSettings);

        // Hitung pengurangan stok + HPP FIFO secara akurat
        const { updatedProducts, totalHpp, itemHppMap } =
          deductMenuStockWithFifo(state[menuKey], cart.items);

        const activeShift = state[shiftKey];
        const seq = state[seqKey];
        const nowDate = new Date();
        const now = nowDate.toISOString();
        const orderNumber = generateOrderNumber(seq);

        // Reset nomor invoice per bulan bila diaktifkan
        const curMonthKey = getCurrentMonthKey();
        const nextInvSeq =
          state.storeSettings.invoiceResetMonthly !== false &&
          state.invoiceMonthKey !== curMonthKey
            ? 1
            : state.invoiceSequence;
        const { invoiceNumber } = generateMonthlyInvoiceNumber(
          nextInvSeq,
          nowDate
        );

        const linkedCustomer = cart.customerId
          ? state[custKey].find((c) => c.id === cart.customerId)
          : undefined;
        const pointsEarned = linkedCustomer
          ? calculateLoyaltyPointsEarned(total)
          : 0;

        // Hitung kembalian
        let computedCashReceived = cashReceived;
        let computedChange: number | undefined;
        if (paymentMethod === PaymentMethod.CASH) {
          computedCashReceived = cashReceived ?? total;
          computedChange = Math.max(0, computedCashReceived - total);
        } else if (
          paymentMethod === PaymentMethod.SPLIT &&
          paymentSplits &&
          paymentSplits.length > 0
        ) {
          const splitSum = paymentSplits.reduce((s, sp) => s + sp.amount, 0);
          computedCashReceived = splitSum;
          computedChange = Math.max(0, splitSum - total);
        }

        const itemsWithCost = cart.items.map((it) => ({
          ...it,
          unitCostFifo: itemHppMap[it.productId] ?? it.unitCostFifo ?? 0,
        }));

        const newOrder: Order = {
          id: `${isTrain ? 'train' : 'ord'}-${Date.now()}`,
          orderNumber,
          invoiceNumber,
          createdAt: now,
          updatedAt: now,
          orderType: cart.orderType,
          customerLabel:
            cart.customerLabel.trim() ||
            (cart.orderType === OrderType.DINE_IN ? 'Meja 01' : 'Pelanggan'),
          customerId: linkedCustomer?.id,
          customerName: linkedCustomer?.name,
          pointsEarned: pointsEarned > 0 ? pointsEarned : undefined,
          voucherCode: cart.voucherCode,
          items: itemsWithCost,
          subtotal,
          discountAmount: discountAmount > 0 ? discountAmount : undefined,
          discountLabel:
            discountAmount > 0 ? cart.discount?.label : undefined,
          serviceChargeAmount:
            serviceChargeAmount > 0 ? serviceChargeAmount : undefined,
          taxAmount: taxAmount > 0 ? taxAmount : undefined,
          total,
          totalHpp,
          grossProfit: total - taxAmount - totalHpp,
          status: OrderStatus.COMPLETED,
          paymentMethod,
          paymentSplits:
            paymentMethod === PaymentMethod.SPLIT ? paymentSplits : undefined,
          cashReceived: computedCashReceived,
          changeAmount: computedChange,
          cashierName:
            state.currentUser?.displayName ||
            activeShift?.cashierName ||
            'Kasir Toko',
          shiftId: activeShift?.id,
        };

        const remainingHeld = cart.resumedFromOrderId
          ? state[heldKey].filter((o) => o.id !== cart.resumedFromOrderId)
          : state[heldKey];

        // Catat mutasi stok keluar untuk setiap item terjual
        const newMovements: StockMovement[] = itemsWithCost.map((it, idx) => ({
          id: `mov-out-${Date.now()}-${idx}`,
          productId: it.productId,
          productName: it.name,
          sku: it.sku || '-',
          qty: -it.quantity,
          type: 'OUT',
          unitCost: it.unitCostFifo ?? 0,
          batchDate: now,
          reason: `Penjualan ${invoiceNumber}`,
          actorName: newOrder.cashierName,
          createdAt: now,
        }));

        // Update poin & voucher pelanggan bila member dipilih
        const updatedCustomers = linkedCustomer
          ? state[custKey].map((c) =>
              c.id === linkedCustomer.id
                ? {
                    ...c,
                    points: c.points + pointsEarned,
                    totalSpent: c.totalSpent + total,
                    visitCount: c.visitCount + 1,
                    vouchers: cart.voucherCode
                      ? c.vouchers.map((v) =>
                          v.code === cart.voucherCode
                            ? { ...v, isUsed: true }
                            : v
                        )
                      : c.vouchers,
                  }
                : c
            )
          : state[custKey];

        const nextOrders = [newOrder, ...state[ordersKey]];
        const nextMovs = [...newMovements, ...state[movKey]].slice(0, 300);

        set({
          [menuKey]: updatedProducts,
          [ordersKey]: nextOrders,
          [heldKey]: remainingHeld,
          [cartKey]: initialDraftCart(),
          [seqKey]: seq + 1,
          [movKey]: nextMovs,
          [custKey]: updatedCustomers,
          ...(isTrain
            ? {}
            : {
                invoiceSequence: nextInvSeq + 1,
                invoiceMonthKey: curMonthKey,
              }),
          lastCompletedOrder: newOrder,
        } as Partial<PosStoreState>);

        if (!isTrain) {
          syncLiveToServer(
            get(),
            {
              menuItems: updatedProducts,
              orders: nextOrders,
              heldOrders: remainingHeld,
              stockMovements: nextMovs,
              customers: updatedCustomers,
              orderSequence: seq + 1,
              invoiceSequence: nextInvSeq + 1,
              invoiceMonthKey: curMonthKey,
            },
            {
              action: 'CREATE_ORDER',
              tableName: 'transactions',
              recordId: invoiceNumber,
              newValue: `Total Rp${total.toLocaleString('id-ID')} (${paymentMethod})`,
            }
          );
        }

        state.pushToast(
          'success',
          `Transaksi ${invoiceNumber} berhasil! Struk siap dicetak.`
        );
        return newOrder;
      },

      holdCurrentOrder: () => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const cartKey = isTrain ? 'trainingDraftCart' : 'draftCart';
        const heldKey = isTrain ? 'trainingHeldOrders' : 'heldOrders';
        const seqKey = isTrain ? 'trainingOrderSequence' : 'orderSequence';
        const shiftKey = isTrain ? 'trainingActiveShift' : 'activeShift';

        const cart = state[cartKey];
        if (cart.items.length === 0) {
          state.pushToast(
            'error',
            'Keranjang masih kosong. Pilih produk dulu sebelum Hold Order.'
          );
          return null;
        }

        const {
          subtotal,
          discountAmount,
          serviceChargeAmount,
          taxAmount,
          total,
        } = calculateCartSummary(cart.items, cart.discount, state.storeSettings);
        const now = new Date().toISOString();
        const seq = state[seqKey];
        const existingHeld = cart.resumedFromOrderId
          ? state[heldKey].find((h) => h.id === cart.resumedFromOrderId)
          : undefined;

        const heldOrder: Order = {
          id:
            existingHeld?.id ||
            `${isTrain ? 'train-hold' : 'hold'}-${Date.now()}`,
          orderNumber: existingHeld?.orderNumber || generateOrderNumber(seq),
          createdAt: existingHeld?.createdAt || now,
          updatedAt: now,
          orderType: cart.orderType,
          customerLabel:
            cart.customerLabel.trim() ||
            (cart.orderType === OrderType.DINE_IN ? 'Meja 01' : 'Takeaway'),
          customerId: cart.customerId,
          items: [...cart.items],
          subtotal,
          discountAmount: discountAmount > 0 ? discountAmount : undefined,
          discountLabel:
            discountAmount > 0 ? cart.discount?.label : undefined,
          serviceChargeAmount:
            serviceChargeAmount > 0 ? serviceChargeAmount : undefined,
          taxAmount: taxAmount > 0 ? taxAmount : undefined,
          total,
          status: OrderStatus.HOLD,
          cashierName:
            state.currentUser?.displayName ||
            state[shiftKey]?.cashierName ||
            'Kasir Toko',
          shiftId: state[shiftKey]?.id,
        };

        const updatedHeld = existingHeld
          ? state[heldKey].map((o) =>
              o.id === existingHeld.id ? heldOrder : o
            )
          : [heldOrder, ...state[heldKey]];

        set({
          [heldKey]: updatedHeld,
          [cartKey]: initialDraftCart(),
          [seqKey]: existingHeld ? seq : seq + 1,
        } as Partial<PosStoreState>);

        if (!isTrain) {
          syncLiveToServer(get(), {
            heldOrders: updatedHeld,
            orderSequence: existingHeld ? seq : seq + 1,
          });
        }

        state.pushToast(
          'info',
          `Pesanan ${heldOrder.orderNumber} (${heldOrder.customerLabel}) ditunda (Hold).`
        );
        return heldOrder;
      },

      resumeHeldOrder: (orderId) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const cartKey = isTrain ? 'trainingDraftCart' : 'draftCart';
        const heldKey = isTrain ? 'trainingHeldOrders' : 'heldOrders';

        const target = state[heldKey].find((o) => o.id === orderId);
        if (!target) return;

        set({
          [cartKey]: {
            items: [...target.items],
            orderType: target.orderType,
            customerLabel: target.customerLabel,
            customerId: target.customerId,
            discount:
              target.discountAmount && target.discountAmount > 0
                ? {
                    type: 'NOMINAL',
                    value: target.discountAmount,
                    label: target.discountLabel,
                  }
                : null,
            resumedFromOrderId: target.id,
          },
          activeTab: ActiveTab.POS,
        } as Partial<PosStoreState>);

        state.pushToast(
          'info',
          `Pesanan ${target.orderNumber} dibuka kembali di kasir.`
        );
      },

      voidOrder: (orderId, reason, authorizedBy) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const heldKey = isTrain ? 'trainingHeldOrders' : 'heldOrders';
        const ordersKey = isTrain ? 'trainingOrders' : 'orders';

        const heldTarget = state[heldKey].find((o) => o.id === orderId);
        const now = new Date().toISOString();

        if (heldTarget) {
          const voided: Order = {
            ...heldTarget,
            status: OrderStatus.VOID,
            updatedAt: now,
            voidReason: reason || 'Dibatalkan kasir',
            authorizedBy,
          };
          const nextHeld = state[heldKey].filter((o) => o.id !== orderId);
          const nextOrders = [voided, ...state[ordersKey]];
          set({
            [heldKey]: nextHeld,
            [ordersKey]: nextOrders,
          } as Partial<PosStoreState>);
          if (!isTrain) {
            syncLiveToServer(get(), { heldOrders: nextHeld, orders: nextOrders });
          }
          state.pushToast(
            'warning',
            `Pesanan ${heldTarget.orderNumber} telah di-Void.`
          );
          return;
        }

        const existingOrder = state[ordersKey].find((o) => o.id === orderId);
        if (existingOrder) {
          const nextOrders = state[ordersKey].map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  status: OrderStatus.VOID,
                  updatedAt: now,
                  voidReason: reason || 'Dibatalkan oleh manajer',
                  authorizedBy,
                }
              : o
          );
          set({ [ordersKey]: nextOrders } as Partial<PosStoreState>);
          if (!isTrain) {
            syncLiveToServer(get(), { orders: nextOrders });
          }
          state.pushToast(
            'warning',
            `Transaksi ${existingOrder.orderNumber} telah di-Void.`
          );
        }
      },

      refundOrderWithAuth: (orderId, reason, authorizedBy) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const ordersKey = isTrain ? 'trainingOrders' : 'orders';
        const menuKey = isTrain ? 'trainingMenuItems' : 'menuItems';
        const movKey = isTrain ? 'trainingStockMovements' : 'stockMovements';

        const target = state[ordersKey].find((o) => o.id === orderId);
        if (!target || target.status !== OrderStatus.COMPLETED) return;

        const now = new Date().toISOString();

        // Kembalikan stok FIFO hasil retur pelanggan
        let nextMenu = [...state[menuKey]];
        const refundMovs: StockMovement[] = [];
        for (const item of target.items) {
          const prod = nextMenu.find((p) => p.id === item.productId);
          if (!prod) continue;
          const unitCost = item.unitCostFifo ?? prod.buyPrice ?? 0;
          nextMenu = nextMenu.map((p) =>
            p.id === prod.id
              ? {
                  ...p,
                  stock:
                    typeof p.stock === 'number'
                      ? p.stock + item.quantity
                      : p.stock,
                  isAvailable: true,
                  stockBatches: addFifoBatch(p.stockBatches, {
                    id: `batch-ret-${Date.now()}-${prod.id}`,
                    productId: prod.id,
                    qtyRemaining: item.quantity,
                    unitCost,
                    batchDate: now,
                    note: `Retur ${target.invoiceNumber || target.orderNumber}`,
                  }),
                }
              : p
          );
          refundMovs.push({
            id: `mov-ret-${Date.now()}-${prod.id}`,
            productId: prod.id,
            productName: prod.name,
            sku: prod.sku,
            qty: item.quantity,
            type: 'REFUND',
            unitCost,
            batchDate: now,
            reason: `Refund: ${reason} (${authorizedBy})`,
            actorName: state.currentUser?.displayName || 'Kasir',
            createdAt: now,
          });
        }

        const nextOrders = state[ordersKey].map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: OrderStatus.REFUNDED,
                updatedAt: now,
                refundReason: reason,
                authorizedBy,
              }
            : o
        );
        const nextMovs = [...refundMovs, ...state[movKey]].slice(0, 300);

        set({
          [ordersKey]: nextOrders,
          [menuKey]: nextMenu,
          [movKey]: nextMovs,
        } as Partial<PosStoreState>);

        if (!isTrain) {
          syncLiveToServer(get(), {
            orders: nextOrders,
            menuItems: nextMenu,
            stockMovements: nextMovs,
          });
        }
        state.pushToast(
          'warning',
          `Transaksi ${target.invoiceNumber || target.orderNumber} berhasil di-Refund & stok dikembalikan.`
        );
      },

      voidCurrentCart: (reason) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const cartKey = isTrain ? 'trainingDraftCart' : 'draftCart';
        const heldKey = isTrain ? 'trainingHeldOrders' : 'heldOrders';
        const ordersKey = isTrain ? 'trainingOrders' : 'orders';
        const seqKey = isTrain ? 'trainingOrderSequence' : 'orderSequence';
        const shiftKey = isTrain ? 'trainingActiveShift' : 'activeShift';

        const cart = state[cartKey];
        if (cart.items.length === 0) return;

        const { subtotal, total } = calculateCartSummary(
          cart.items,
          cart.discount,
          state.storeSettings
        );
        const now = new Date().toISOString();
        const seq = state[seqKey];

        const voided: Order = {
          id: `${isTrain ? 'train-void' : 'void'}-${Date.now()}`,
          orderNumber: generateOrderNumber(seq),
          createdAt: now,
          updatedAt: now,
          orderType: cart.orderType,
          customerLabel: cart.customerLabel || 'Pelanggan',
          items: [...cart.items],
          subtotal,
          total,
          status: OrderStatus.VOID,
          voidReason: reason || 'Dibatalkan sebelum bayar',
          cashierName:
            state.currentUser?.displayName ||
            state[shiftKey]?.cashierName ||
            'Kasir Toko',
          shiftId: state[shiftKey]?.id,
        };

        const remainingHeld = cart.resumedFromOrderId
          ? state[heldKey].filter((o) => o.id !== cart.resumedFromOrderId)
          : state[heldKey];
        const nextOrders = [voided, ...state[ordersKey]];

        set({
          [ordersKey]: nextOrders,
          [heldKey]: remainingHeld,
          [cartKey]: initialDraftCart(),
          [seqKey]: seq + 1,
        } as Partial<PosStoreState>);

        if (!isTrain) {
          syncLiveToServer(get(), {
            orders: nextOrders,
            heldOrders: remainingHeld,
            orderSequence: seq + 1,
          });
        }

        state.pushToast(
          'warning',
          `Pesanan dibatalkan (${voided.orderNumber}) & dicatat sebagai Void.`
        );
      },

      openShift: (cashierName, openingCash) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const shiftKey = isTrain ? 'trainingActiveShift' : 'activeShift';

        const cleanName = cashierName.trim() || 'Kasir Baru';
        const newShift: ShiftRecord = {
          id: `${isTrain ? 'train-shift' : 'shift'}-${Date.now()}`,
          cashierName: cleanName,
          openedAt: new Date().toISOString(),
          openingCash: Math.max(0, openingCash),
          expectedCash: Math.max(0, openingCash),
          totalCashSales: 0,
          totalQrisSales: 0,
          totalDebitSales: 0,
          totalTransferSales: 0,
          totalVoucherSales: 0,
          totalCashIn: 0,
          totalCashOut: 0,
          totalTransactions: 0,
          status: 'OPEN',
        };

        set({ [shiftKey]: newShift } as Partial<PosStoreState>);
        if (!isTrain) {
          syncLiveToServer(get(), { activeShift: newShift });
        }
        state.pushToast(
          'success',
          `Shift dibuka oleh ${cleanName} dengan modal awal aman.`
        );
      },

      addCashDrawerEntry: (type, amount, note) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const shiftKey = isTrain ? 'trainingActiveShift' : 'activeShift';
        const entryKey = isTrain ? 'trainingCashEntries' : 'cashEntries';
        const active = state[shiftKey];

        if (!active) {
          state.pushToast('error', 'Buka shift dulu sebelum mencatat kas.');
          return null;
        }
        if (amount <= 0 || !note.trim()) {
          state.pushToast('error', 'Isi nominal dan keterangan kas dengan lengkap.');
          return null;
        }

        const entry: CashDrawerEntry = {
          id: `cash-${Date.now()}`,
          shiftId: active.id,
          type,
          amount: Math.round(amount),
          note: note.trim(),
          createdAt: new Date().toISOString(),
        };

        const nextEntries = [entry, ...state[entryKey]];
        set({ [entryKey]: nextEntries } as Partial<PosStoreState>);
        if (!isTrain) {
          syncLiveToServer(get(), { cashEntries: nextEntries });
        }
        state.pushToast(
          'success',
          type === 'IN'
            ? `Kas masuk Rp ${entry.amount.toLocaleString('id-ID')} dicatat.`
            : `Kas keluar Rp ${entry.amount.toLocaleString('id-ID')} dicatat.`
        );
        return entry;
      },

      closeShift: (actualCash, notes) => {
        const state = get();
        const isTrain = state.isTrainingMode;
        const shiftKey = isTrain ? 'trainingActiveShift' : 'activeShift';
        const historyKey = isTrain ? 'trainingShiftHistory' : 'shiftHistory';
        const ordersKey = isTrain ? 'trainingOrders' : 'orders';
        const entryKey = isTrain ? 'trainingCashEntries' : 'cashEntries';

        const active = state[shiftKey];
        if (!active) return null;

        const summary = calculateShiftSummary(
          active,
          state[ordersKey],
          state[entryKey]
        );
        const variance = calculateShiftVariance(summary.expectedCash, actualCash);

        const closedShift: ShiftRecord = {
          ...active,
          closedAt: new Date().toISOString(),
          expectedCash: summary.expectedCash,
          actualCash,
          variance,
          totalCashSales: summary.totalCashSales,
          totalQrisSales: summary.totalQrisSales,
          totalDebitSales: summary.totalDebitSales,
          totalTransferSales: summary.totalTransferSales,
          totalVoucherSales: summary.totalVoucherSales,
          totalCashIn: summary.totalCashIn,
          totalCashOut: summary.totalCashOut,
          totalTransactions: summary.totalTransactions,
          notes: notes?.trim() || undefined,
          status: 'CLOSED',
        };

        const nextHistory = [closedShift, ...state[historyKey]];
        set({
          [shiftKey]: null,
          [historyKey]: nextHistory,
        } as Partial<PosStoreState>);
        if (!isTrain) {
          syncLiveToServer(get(), {
            activeShift: null,
            shiftHistory: nextHistory,
          });
        }
        state.pushToast(
          'success',
          `Shift ${active.cashierName} ditutup. Rekap kas siap dicetak!`
        );
        return closedShift;
      },

      addAdjustmentJournalWithAuth: ({ type, amount, reason, authorizedBy }) => {
        const state = get();
        const entry: AdjustmentJournalEntry = {
          id: `jrn-${Date.now()}`,
          type,
          amount: Math.round(amount),
          reason: reason.trim(),
          authorizedBy,
          createdAt: new Date().toISOString(),
        };
        const nextJournals = [entry, ...state.adjustmentJournals];
        set({ adjustmentJournals: nextJournals });
        syncLiveToServer(
          get(),
          { adjustmentJournals: nextJournals },
          {
            action: 'ADJUSTMENT_JOURNAL',
            tableName: 'adjustment_journals',
            recordId: entry.id,
            newValue: `${type} Rp${entry.amount.toLocaleString('id-ID')} (${reason})`,
          }
        );
        state.pushToast(
          'success',
          'Jurnal penyesuaian dicatat & laporan versi baru siap disimpan.'
        );
      },
    }),
    {
      name: 'kasir-umkm-pro-storage-v4',
      partialize: (state) => ({
        hasSeenOnboarding: state.hasSeenOnboarding,
        storeSettings: state.storeSettings,
        menuItems: state.menuItems,
        stockMovements: state.stockMovements,
        draftCart: state.draftCart,
        orders: state.orders,
        heldOrders: state.heldOrders,
        customers: state.customers,
        promos: state.promos,
        activeShift: state.activeShift,
        shiftHistory: state.shiftHistory,
        cashEntries: state.cashEntries,
        adjustmentJournals: state.adjustmentJournals,
        reportVersions: state.reportVersions,
        orderSequence: state.orderSequence,
        invoiceSequence: state.invoiceSequence,
        invoiceMonthKey: state.invoiceMonthKey,
      }),
    }
  )
);
