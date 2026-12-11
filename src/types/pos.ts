/**
 * Tipe data utama untuk aplikasi Kasir UMKM Pro.
 */

export enum ProductCategory {
  ALL = 'Semua',
  COFFEE = 'Coffee',
  NON_COFFEE = 'Non-Coffee',
  SNACK = 'Snack',
  DESSERT = 'Dessert',
}

export enum DrinkSize {
  REGULAR = 'Regular',
  LARGE = 'Large',
}

export enum DrinkTemp {
  HOT = 'Hot',
  ICE = 'Ice',
}

export enum OrderType {
  DINE_IN = 'Dine In',
  TAKEAWAY = 'Takeaway',
}

export enum PaymentMethod {
  CASH = 'CASH',
  QRIS = 'QRIS',
  DEBIT = 'DEBIT',
  TRANSFER = 'TRANSFER',
  VOUCHER = 'VOUCHER',
  SPLIT = 'SPLIT',
}

export enum OrderStatus {
  HOLD = 'HOLD',
  COMPLETED = 'COMPLETED',
  VOID = 'VOID',
  REFUNDED = 'REFUNDED',
}

export enum ActiveTab {
  POS = 'pos',
  MENU = 'menu',
  ORDERS = 'orders',
  LOYALTY = 'loyalty',
  SHIFT = 'shift',
  REPORTS = 'reports',
}

export enum ReportPeriod {
  DAILY = 'Harian',
  WEEKLY = 'Mingguan',
  MONTHLY = 'Bulanan',
}

export type DiscountType = 'PERCENT' | 'NOMINAL';

export interface DiscountConfig {
  type: DiscountType;
  value: number;
  label?: string;
}

/** Batch stok FIFO untuk perhitungan HPP akurat */
export interface StockBatch {
  id: string;
  productId: string;
  qtyRemaining: number;
  unitCost: number;
  batchDate: string; // ISO timestamp
  note?: string;
}

/** Riwayat mutasi stok (Masuk, Keluar penjualan, Penyesuaian, Retur) */
export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  qty: number;
  type: 'IN' | 'OUT' | 'ADJUSTMENT' | 'REFUND';
  unitCost: number;
  batchDate: string;
  reason?: string;
  actorName: string;
  createdAt: string;
}

/** Rekening Bank Transfer Toko (Hanya dapat diubah oleh Owner) */
export interface BankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}

/** Pengaturan Toko, Pajak, & Struk */
export interface StoreSettings {
  storeName: string;
  tagline: string;
  address: string;
  phone: string;
  receiptFooter: string;
  taxEnabled: boolean;
  taxRatePercent: number;
  serviceChargeEnabled: boolean;
  serviceChargePercent: number;
  invoiceResetMonthly?: boolean;
  qrisImageUrl?: string;
  bankAccounts?: BankAccount[];
}

/** Definisi satu produk pada katalog UMKM */
export interface Product {
  id: string;
  sku: string;
  name: string;
  category: Exclude<ProductCategory, ProductCategory.ALL>;
  buyPrice: number; // Harga beli / modal default
  price: number; // Harga jual
  description: string;
  hasVariants: boolean;
  availableTemps?: DrinkTemp[];
  imageUrl?: string;
  illustrationKey: string;
  isPopular?: boolean;
  isAvailable?: boolean;
  stock?: number;
  minStockAlert?: number;
  stockBatches?: StockBatch[];
}

/** Item yang sudah masuk ke dalam keranjang belanja */
export interface CartItem {
  cartItemId: string;
  productId: string;
  sku?: string;
  name: string;
  category: Exclude<ProductCategory, ProductCategory.ALL>;
  basePrice: number;
  unitPrice: number;
  unitCostFifo?: number;
  quantity: number;
  size?: DrinkSize;
  temp?: DrinkTemp;
  notes?: string;
  extraShot?: boolean;
  isPromoFree?: boolean;
  promoLabel?: string;
}

/** Rincian Split Bill untuk pembayaran lebih dari satu metode */
export interface PaymentSplit {
  method: Exclude<PaymentMethod, PaymentMethod.SPLIT>;
  amount: number;
  reference?: string;
}

/** Data pesanan lengkap */
export interface Order {
  id: string;
  orderNumber: string;
  invoiceNumber?: string;
  createdAt: string;
  updatedAt: string;
  orderType: OrderType;
  customerLabel: string;
  customerId?: string;
  customerName?: string;
  pointsEarned?: number;
  pointsRedeemed?: number;
  voucherCode?: string;
  items: CartItem[];
  subtotal: number;
  discountAmount?: number;
  discountLabel?: string;
  taxAmount?: number;
  serviceChargeAmount?: number;
  total: number;
  totalHpp?: number;
  grossProfit?: number;
  status: OrderStatus;
  paymentMethod?: PaymentMethod;
  paymentSplits?: PaymentSplit[];
  cashReceived?: number;
  changeAmount?: number;
  cashierName: string;
  voidReason?: string;
  refundReason?: string;
  authorizedBy?: string;
  shiftId?: string;
}

/** Database Pelanggan & Loyalitas */
export interface CustomerVoucher {
  code: string;
  discountAmount: number;
  minSpend: number;
  redeemedAt: string;
  isUsed: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  points: number;
  totalSpent: number;
  visitCount: number;
  vouchers: CustomerVoucher[];
  createdAt: string;
}

/** Manajemen Promo (Persen/Nominal, BOGO, PWP, Jadwal Jam/Hari) */
export type PromoType = 'PERCENT' | 'NOMINAL' | 'BOGO' | 'PWP';

export interface Promo {
  id: string;
  name: string;
  type: PromoType;
  value: number; // % untuk PERCENT, Rp untuk NOMINAL, harga khusus untuk PWP
  buyProductId?: string; // Produk pemicu BOGO
  rewardProductId?: string; // Produk bonus BOGO / PWP
  minSpend?: number;
  activeDays?: number[]; // 0 = Minggu ... 6 = Sabtu
  startTime?: string; // "HH:MM"
  endTime?: string; // "HH:MM"
  isActive: boolean;
  createdAt: string;
}

/** Catatan Kas Masuk / Kas Keluar pada Laci Kasir selama Shift */
export interface CashDrawerEntry {
  id: string;
  shiftId: string;
  type: 'IN' | 'OUT';
  amount: number;
  note: string;
  createdAt: string;
}

/** Catatan Shift Kasir */
export interface ShiftRecord {
  id: string;
  cashierName: string;
  openedAt: string;
  closedAt?: string;
  openingCash: number;
  expectedCash: number;
  actualCash?: number;
  variance?: number;
  totalCashSales: number;
  totalQrisSales: number;
  totalDebitSales: number;
  totalTransferSales?: number;
  totalVoucherSales?: number;
  totalCashIn?: number;
  totalCashOut?: number;
  totalTransactions: number;
  notes?: string;
  status: 'OPEN' | 'CLOSED';
}

/** Jurnal Penyesuaian Laporan Keuangan (Memerlukan PIN Manajer/Owner) */
export interface AdjustmentJournalEntry {
  id: string;
  type: 'INCOME' | 'EXPENSE' | 'COGS_CORRECTION' | 'CASH_ADJUSTMENT';
  amount: number;
  reason: string;
  authorizedBy: string;
  createdAt: string;
}

/** Versi Snapshot Laporan Keuangan Read-Only */
export interface ReportVersion {
  id: string;
  reportType: 'LABA_RUGI' | 'NERACA' | 'ARUS_KAS' | 'REKAP_OMZET';
  version: number;
  periodLabel: string;
  note?: string;
  snapshotJson: {
    totalRevenue: number;
    totalHpp: number;
    grossProfit: number;
    netProfit: number;
    totalTransactions: number;
  };
  createdBy: string;
  createdAt: string;
}

/** Audit Trail Sistem (Immutable) */
export interface AuditLogEntry {
  id: string;
  userId: string;
  userName: string;
  userRole: string;
  action: string;
  tableName: string;
  recordId: string;
  oldValue?: string;
  newValue?: string;
  ip?: string;
  userAgent?: string;
  createdAt: string;
}

/** Pesan notifikasi ramah pengguna */
export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

/** Peran pengguna kasir/manajer/owner (Least Privilege) */
export type UserRole = 'OWNER' | 'MANAGER' | 'KASIR' | 'ADMIN';

/** Profil akun pengguna aman (tanpa hash/salt password atau PIN) */
export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  hasFinancePin?: boolean;
  createdAt: string;
  updatedAt: string;
  isEnvAdmin?: boolean;
}

/** Status inisialisasi autentikasi server */
export interface AuthStatus {
  needsSetup: boolean;
  envAdminConfigured: boolean;
}
