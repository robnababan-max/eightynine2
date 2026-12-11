import {
  AdjustmentJournalEntry,
  BankAccount,
  CartItem,
  CashDrawerEntry,
  DiscountConfig,
  DrinkSize,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentSplit,
  Product,
  ProductCategory,
  Promo,
  ReportPeriod,
  ShiftRecord,
  StockBatch,
  StoreSettings,
  UserRole,
} from '../types/pos';

export const LARGE_SIZE_SURCHARGE = 5000;
export const EXTRA_SHOT_SURCHARGE = 5000;
export const LOYALTY_RUPIAH_PER_POINT = 10000;

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'Kasir UMKM Pro',
  tagline: 'Kasir Cepat · Stok FIFO · Laporan Aman',
  address: '',
  phone: '',
  receiptFooter: 'Terima kasih telah berbelanja! Simpan struk sebagai bukti sah.',
  taxEnabled: false,
  taxRatePercent: 10,
  serviceChargeEnabled: false,
  serviceChargePercent: 5,
  invoiceResetMonthly: true,
  qrisImageUrl: '',
  bankAccounts: [],
};

/** Normalisasi role lama ('ADMIN') menjadi 'OWNER' untuk konsistensi RBAC */
export function normalizeUserRole(role?: UserRole | string): 'OWNER' | 'MANAGER' | 'KASIR' {
  if (role === 'OWNER' || role === 'ADMIN') return 'OWNER';
  if (role === 'MANAGER') return 'MANAGER';
  return 'KASIR';
}

export function isOwnerRole(role?: UserRole | string): boolean {
  return normalizeUserRole(role) === 'OWNER';
}

export function sanitizeBankAccounts(accounts?: BankAccount[]): BankAccount[] {
  if (!Array.isArray(accounts)) return [];
  return accounts
    .slice(0, 6)
    .map((acc, idx) => ({
      id: String(acc?.id || `bank-${Date.now()}-${idx}`).slice(0, 60),
      bankName: String(acc?.bankName || '').trim().slice(0, 40),
      accountNumber: String(acc?.accountNumber || '').trim().slice(0, 40),
      accountHolder: String(acc?.accountHolder || '').trim().slice(0, 60),
    }))
    .filter((acc) => acc.bankName.length > 0 && acc.accountNumber.length > 0);
}

export function canAccessFinancialReports(role?: UserRole | string): boolean {
  const r = normalizeUserRole(role);
  return r === 'OWNER' || r === 'MANAGER';
}

export function canManageInventoryAndPromos(role?: UserRole | string): boolean {
  const r = normalizeUserRole(role);
  return r === 'OWNER' || r === 'MANAGER';
}

/**
 * Format angka menjadi Rupiah Indonesia yang rapi, contoh: "Rp 25.000"
 */
export function formatRupiah(amount: number): string {
  const safeValue = Number.isFinite(amount) ? Math.round(amount) : 0;
  const formatted = Math.abs(safeValue)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return safeValue < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

export function calculateCartItemPrice(
  basePrice: number,
  size?: DrinkSize,
  extraShot?: boolean
): number {
  let price = basePrice;
  if (size === DrinkSize.LARGE) {
    price += LARGE_SIZE_SURCHARGE;
  }
  if (extraShot) {
    price += EXTRA_SHOT_SURCHARGE;
  }
  return price;
}

export function calculateCartSummary(
  items: CartItem[],
  discount?: DiscountConfig | null,
  settings?: StoreSettings | null
): {
  subtotal: number;
  discountAmount: number;
  serviceChargeAmount: number;
  taxAmount: number;
  total: number;
  itemCount: number;
} {
  const subtotal = items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  let discountAmount = 0;
  if (discount && discount.value > 0 && subtotal > 0) {
    if (discount.type === 'PERCENT') {
      const pct = Math.min(100, Math.max(0, discount.value));
      discountAmount = Math.round((subtotal * pct) / 100);
    } else {
      discountAmount = Math.min(subtotal, Math.round(Math.max(0, discount.value)));
    }
  }

  const afterDiscount = Math.max(0, subtotal - discountAmount);
  const serviceChargeAmount =
    settings?.serviceChargeEnabled && settings.serviceChargePercent > 0
      ? Math.round((afterDiscount * settings.serviceChargePercent) / 100)
      : 0;
  const taxAmount =
    settings?.taxEnabled && settings.taxRatePercent > 0
      ? Math.round(
          ((afterDiscount + serviceChargeAmount) * settings.taxRatePercent) /
            100
        )
      : 0;

  return {
    subtotal,
    discountAmount,
    serviceChargeAmount,
    taxAmount,
    total: afterDiscount + serviceChargeAmount + taxAmount,
    itemCount,
  };
}

export function isProductOrderable(product: Product): boolean {
  if (product.isAvailable === false) return false;
  if (typeof product.stock === 'number' && product.stock <= 0) return false;
  return true;
}

/**
 * Konsumsi stok menggunakan metode FIFO (First-In-First-Out)
 * berdasarkan batchDate tertua terlebih dahulu untuk menghitung HPP (COGS) secara akurat.
 */
export function consumeFifoStock(
  batches: StockBatch[] | undefined,
  qtyNeeded: number,
  fallbackUnitCost: number
): {
  updatedBatches: StockBatch[];
  totalCost: number;
  unitCostAvg: number;
} {
  const safeQty = Math.max(0, Math.round(qtyNeeded));
  if (safeQty === 0) {
    return {
      updatedBatches: batches ? [...batches] : [],
      totalCost: 0,
      unitCostAvg: fallbackUnitCost,
    };
  }

  if (!batches || batches.length === 0) {
    return {
      updatedBatches: [],
      totalCost: safeQty * Math.max(0, fallbackUnitCost),
      unitCostAvg: Math.max(0, fallbackUnitCost),
    };
  }

  const sorted = [...batches]
    .map((b) => ({ ...b }))
    .sort((a, b) => new Date(a.batchDate).getTime() - new Date(b.batchDate).getTime());

  let remainingToTake = safeQty;
  let totalCost = 0;

  for (const batch of sorted) {
    if (remainingToTake <= 0) break;
    if (batch.qtyRemaining <= 0) continue;

    const take = Math.min(batch.qtyRemaining, remainingToTake);
    batch.qtyRemaining -= take;
    remainingToTake -= take;
    totalCost += take * batch.unitCost;
  }

  // Jika stok batch kurang dari qty terjual, gunakan fallbackUnitCost untuk sisa
  if (remainingToTake > 0) {
    totalCost += remainingToTake * Math.max(0, fallbackUnitCost);
  }

  const updatedBatches = sorted.filter((b) => b.qtyRemaining > 0);
  return {
    updatedBatches,
    totalCost: Math.round(totalCost),
    unitCostAvg: Math.round(totalCost / safeQty),
  };
}

export function addFifoBatch(
  existingBatches: StockBatch[] | undefined,
  newBatch: StockBatch
): StockBatch[] {
  return [...(existingBatches ?? []), newBatch].sort(
    (a, b) => new Date(a.batchDate).getTime() - new Date(b.batchDate).getTime()
  );
}

/**
 * Kurangi stok produk + batch FIFO saat transaksi berhasil dan kembalikan total HPP FIFO.
 */
export function deductMenuStockWithFifo(
  products: Product[],
  items: CartItem[]
): {
  updatedProducts: Product[];
  totalHpp: number;
  itemHppMap: Record<string, number>;
} {
  const qtyByProductId = new Map<string, number>();
  for (const item of items) {
    qtyByProductId.set(
      item.productId,
      (qtyByProductId.get(item.productId) ?? 0) + item.quantity
    );
  }

  let totalHpp = 0;
  const itemHppMap: Record<string, number> = {};

  const updatedProducts = products.map((product) => {
    const orderedQty = qtyByProductId.get(product.id);
    if (!orderedQty) return product;

    const fifoResult = consumeFifoStock(
      product.stockBatches,
      orderedQty,
      product.buyPrice ?? 0
    );
    totalHpp += fifoResult.totalCost;
    itemHppMap[product.id] = fifoResult.unitCostAvg;

    const nextStock =
      typeof product.stock === 'number'
        ? Math.max(0, product.stock - orderedQty)
        : undefined;

    return {
      ...product,
      stock: nextStock,
      stockBatches:
        product.stockBatches && product.stockBatches.length > 0
          ? fifoResult.updatedBatches
          : product.stockBatches,
    };
  });

  return { updatedProducts, totalHpp, itemHppMap };
}

/** Kompatibilitas helper lama */
export function deductMenuStock(products: Product[], items: CartItem[]): Product[] {
  return deductMenuStockWithFifo(products, items).updatedProducts;
}

export function calculateChange(
  total: number,
  cashReceived: number
): {
  change: number;
  isSufficient: boolean;
  shortfall: number;
} {
  const safeTotal = Math.max(0, total);
  const safeCash = Math.max(0, cashReceived);
  if (safeCash >= safeTotal) {
    return {
      change: safeCash - safeTotal,
      isSufficient: true,
      shortfall: 0,
    };
  }
  return {
    change: 0,
    isSufficient: false,
    shortfall: safeTotal - safeCash,
  };
}

/** Validasi ketat pembayaran tunggal maupun Split Bill: tolak jika uang bayar < total tagihan */
export function validatePaymentAllocation(
  total: number,
  splits: PaymentSplit[]
): { valid: boolean; paidTotal: number; change: number; shortfall: number; error?: string } {
  const safeTotal = Math.max(0, Math.round(total));
  const paidTotal = splits.reduce((s, p) => s + Math.max(0, Math.round(p.amount)), 0);

  if (splits.length === 0) {
    return {
      valid: false,
      paidTotal: 0,
      change: 0,
      shortfall: safeTotal,
      error: 'Pilih metode pembayaran terlebih dahulu.',
    };
  }

  if (paidTotal < safeTotal) {
    const shortfall = safeTotal - paidTotal;
    return {
      valid: false,
      paidTotal,
      change: 0,
      shortfall,
      error: `Pembayaran masih kurang ${formatRupiah(shortfall)}.`,
    };
  }

  return {
    valid: true,
    paidTotal,
    change: paidTotal - safeTotal,
    shortfall: 0,
  };
}

export function generateOrderNumber(sequenceNumber: number): string {
  const padded = String(Math.max(1, sequenceNumber)).padStart(3, '0');
  return `89-${padded}`;
}

/** Nomor invoice otomatis yang dapat di-reset per bulan: INV-202612-0001 */
export function generateMonthlyInvoiceNumber(
  sequenceNumber: number,
  date: Date = new Date()
): { invoiceNumber: string; monthKey: string } {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const monthKey = `${year}${month}`;
  const seq = String(Math.max(1, sequenceNumber)).padStart(4, '0');
  return {
    invoiceNumber: `INV-${monthKey}-${seq}`,
    monthKey,
  };
}

export function generateQrisPayload(
  orderNumber: string,
  amount: number
): string {
  const cleanAmount = Math.round(Math.max(0, amount));
  return `00020101021226610014ID.CO.QRIS.WWW0118936008980000089890215KASIR_UMKM_PRO0303UMI52045812530336054${String(
    cleanAmount
  ).length
    .toString()
    .padStart(2, '0')}${cleanAmount}5802ID5915KASIR UMKM PRO6007JAKARTA62${(
    orderNumber.length + 4
  )
    .toString()
    .padStart(2, '0')}01${String(orderNumber.length).padStart(
    2,
    '0'
  )}${orderNumber}6304E890`;
}

/** Cek apakah promo aktif pada hari & jam tertentu */
export function isPromoActiveAt(promo: Promo, now: Date = new Date()): boolean {
  if (!promo.isActive) return false;
  if (promo.activeDays && promo.activeDays.length > 0) {
    if (!promo.activeDays.includes(now.getDay())) return false;
  }
  if (promo.startTime && promo.endTime) {
    const currentHm = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    if (currentHm < promo.startTime || currentHm > promo.endTime) {
      return false;
    }
  }
  return true;
}

/** Hitung efek promo (Percent, Nominal, Buy 1 Get 1, PWP) pada keranjang */
export function evaluatePromoForCart(
  promo: Promo,
  items: CartItem[],
  products: Product[],
  now: Date = new Date()
): {
  eligible: boolean;
  reason?: string;
  discount?: DiscountConfig;
  bonusProduct?: { product: Product; unitPrice: number; label: string };
} {
  if (!isPromoActiveAt(promo, now)) {
    return { eligible: false, reason: 'Promo sedang di luar jadwal aktif.' };
  }

  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  if (promo.minSpend && subtotal < promo.minSpend) {
    return {
      eligible: false,
      reason: `Minimal belanja ${formatRupiah(promo.minSpend)} untuk promo ini.`,
    };
  }

  if (promo.type === 'PERCENT' || promo.type === 'NOMINAL') {
    return {
      eligible: true,
      discount: {
        type: promo.type,
        value: promo.value,
        label: promo.name,
      },
    };
  }

  if (promo.type === 'BOGO') {
    const triggerQty = promo.buyProductId
      ? items
          .filter((i) => i.productId === promo.buyProductId && !i.isPromoFree)
          .reduce((s, i) => s + i.quantity, 0)
      : items.filter((i) => !i.isPromoFree).reduce((s, i) => s + i.quantity, 0);

    if (triggerQty < 1) {
      return { eligible: false, reason: 'Belum ada produk syarat Buy 1 Get 1 di keranjang.' };
    }
    const rewardProd =
      products.find((p) => p.id === (promo.rewardProductId || promo.buyProductId)) ||
      products.find((p) => items.some((i) => i.productId === p.id));

    if (!rewardProd) {
      return { eligible: false, reason: 'Produk bonus tidak ditemukan.' };
    }
    return {
      eligible: true,
      bonusProduct: {
        product: rewardProd,
        unitPrice: 0,
        label: `Gratis (${promo.name})`,
      },
    };
  }

  if (promo.type === 'PWP') {
    const rewardProd = products.find((p) => p.id === promo.rewardProductId);
    if (!rewardProd) {
      return { eligible: false, reason: 'Produk tebus murah (PWP) tidak ditemukan.' };
    }
    return {
      eligible: true,
      bonusProduct: {
        product: rewardProd,
        unitPrice: Math.max(0, promo.value),
        label: `Tebus Murah (${promo.name})`,
      },
    };
  }

  return { eligible: false };
}

/** Hitung poin reward loyalitas (1 poin setiap Rp 10.000 belanja) */
export function calculateLoyaltyPointsEarned(totalAmount: number): number {
  if (totalAmount <= 0) return 0;
  return Math.floor(totalAmount / LOYALTY_RUPIAH_PER_POINT);
}

export function calculateShiftSummary(
  shift: ShiftRecord,
  orders: Order[],
  cashEntries: CashDrawerEntry[] = []
): {
  totalCashSales: number;
  totalQrisSales: number;
  totalDebitSales: number;
  totalTransferSales: number;
  totalVoucherSales: number;
  totalCashIn: number;
  totalCashOut: number;
  totalRevenue: number;
  totalTransactions: number;
  expectedCash: number;
} {
  const shiftStartMs = new Date(shift.openedAt).getTime();
  const shiftEndMs = shift.closedAt
    ? new Date(shift.closedAt).getTime()
    : Number.POSITIVE_INFINITY;

  const relevantOrders = orders.filter((order) => {
    if (order.status !== OrderStatus.COMPLETED) return false;
    if (order.shiftId) {
      return order.shiftId === shift.id;
    }
    const t = new Date(order.createdAt).getTime();
    return t >= shiftStartMs && t <= shiftEndMs;
  });

  let totalCashSales = 0;
  let totalQrisSales = 0;
  let totalDebitSales = 0;
  let totalTransferSales = 0;
  let totalVoucherSales = 0;

  for (const order of relevantOrders) {
    if (order.paymentMethod === PaymentMethod.SPLIT && order.paymentSplits?.length) {
      for (const split of order.paymentSplits) {
        if (split.method === PaymentMethod.CASH) totalCashSales += split.amount;
        else if (split.method === PaymentMethod.QRIS) totalQrisSales += split.amount;
        else if (split.method === PaymentMethod.DEBIT) totalDebitSales += split.amount;
        else if (split.method === PaymentMethod.TRANSFER) totalTransferSales += split.amount;
        else if (split.method === PaymentMethod.VOUCHER) totalVoucherSales += split.amount;
      }
      // Kurangi kembalian tunai jika split mengandung cash berlebih
      if (order.changeAmount && order.changeAmount > 0) {
        totalCashSales = Math.max(0, totalCashSales - order.changeAmount);
      }
    } else if (order.paymentMethod === PaymentMethod.CASH) {
      totalCashSales += order.total;
    } else if (order.paymentMethod === PaymentMethod.QRIS) {
      totalQrisSales += order.total;
    } else if (order.paymentMethod === PaymentMethod.DEBIT) {
      totalDebitSales += order.total;
    } else if (order.paymentMethod === PaymentMethod.TRANSFER) {
      totalTransferSales += order.total;
    } else if (order.paymentMethod === PaymentMethod.VOUCHER) {
      totalVoucherSales += order.total;
    }
  }

  const relevantCashEntries = cashEntries.filter((e) => e.shiftId === shift.id);
  const totalCashIn = relevantCashEntries
    .filter((e) => e.type === 'IN')
    .reduce((sum, e) => sum + e.amount, 0);
  const totalCashOut = relevantCashEntries
    .filter((e) => e.type === 'OUT')
    .reduce((sum, e) => sum + e.amount, 0);

  return {
    totalCashSales,
    totalQrisSales,
    totalDebitSales,
    totalTransferSales,
    totalVoucherSales,
    totalCashIn,
    totalCashOut,
    totalRevenue:
      totalCashSales +
      totalQrisSales +
      totalDebitSales +
      totalTransferSales +
      totalVoucherSales,
    totalTransactions: relevantOrders.length,
    expectedCash:
      shift.openingCash + totalCashSales + totalCashIn - totalCashOut,
  };
}

export function calculateShiftVariance(
  expectedCash: number,
  actualCash: number
): number {
  return actualCash - expectedCash;
}

export interface SalesBucket {
  label: string;
  revenue: number;
  transactions: number;
}

export interface TopProductStat {
  productId: string;
  name: string;
  quantity: number;
  revenue: number;
}

export interface AggregatedReport {
  totalRevenue: number;
  totalDiscount: number;
  totalTax: number;
  totalHpp: number;
  grossProfit: number;
  totalTransactions: number;
  averageTicket: number;
  topProduct: TopProductStat | null;
  topProducts: TopProductStat[];
  paymentBreakdown: {
    [PaymentMethod.CASH]: { count: number; total: number };
    [PaymentMethod.QRIS]: { count: number; total: number };
    [PaymentMethod.DEBIT]: { count: number; total: number };
    [PaymentMethod.TRANSFER]: { count: number; total: number };
    [PaymentMethod.VOUCHER]: { count: number; total: number };
  };
  chartBuckets: SalesBucket[];
}

export function aggregateSalesReport(
  orders: Order[],
  period: ReportPeriod,
  startDate?: string,
  endDate?: string,
  products: Product[] = []
): AggregatedReport {
  const completedOrders = orders.filter((o) => {
    if (o.status !== OrderStatus.COMPLETED) return false;
    const dateKey = o.createdAt.slice(0, 10);
    if (startDate && dateKey < startDate) return false;
    if (endDate && dateKey > endDate) return false;
    return true;
  });

  const buyPriceMap = new Map<string, number>();
  for (const p of products) {
    buyPriceMap.set(p.id, p.buyPrice ?? Math.round(p.price * 0.45));
  }

  let totalRevenue = 0;
  let totalDiscount = 0;
  let totalTax = 0;
  let totalHpp = 0;

  const paymentBreakdown = {
    [PaymentMethod.CASH]: { count: 0, total: 0 },
    [PaymentMethod.QRIS]: { count: 0, total: 0 },
    [PaymentMethod.DEBIT]: { count: 0, total: 0 },
    [PaymentMethod.TRANSFER]: { count: 0, total: 0 },
    [PaymentMethod.VOUCHER]: { count: 0, total: 0 },
  };

  const productMap = new Map<string, TopProductStat>();
  const bucketMap = new Map<string, SalesBucket>();

  for (const order of completedOrders) {
    totalRevenue += order.total;
    totalDiscount += order.discountAmount ?? 0;
    totalTax += order.taxAmount ?? 0;

    let orderHpp = order.totalHpp;
    if (typeof orderHpp !== 'number') {
      orderHpp = order.items.reduce((sum, item) => {
        const unitCost =
          item.unitCostFifo ??
          buyPriceMap.get(item.productId) ??
          Math.round(item.unitPrice * 0.45);
        return sum + unitCost * item.quantity;
      }, 0);
    }
    totalHpp += orderHpp;

    if (order.paymentMethod === PaymentMethod.SPLIT && order.paymentSplits?.length) {
      for (const split of order.paymentSplits) {
        if (paymentBreakdown[split.method]) {
          paymentBreakdown[split.method].count += 1;
          paymentBreakdown[split.method].total += split.amount;
        }
      }
    } else if (
      order.paymentMethod &&
      order.paymentMethod !== PaymentMethod.SPLIT &&
      paymentBreakdown[order.paymentMethod]
    ) {
      paymentBreakdown[order.paymentMethod].count += 1;
      paymentBreakdown[order.paymentMethod].total += order.total;
    }

    for (const item of order.items) {
      const existing = productMap.get(item.productId);
      const itemRev = item.unitPrice * item.quantity;
      if (existing) {
        existing.quantity += item.quantity;
        existing.revenue += itemRev;
      } else {
        productMap.set(item.productId, {
          productId: item.productId,
          name: item.name,
          quantity: item.quantity,
          revenue: itemRev,
        });
      }
    }

    const d = new Date(order.createdAt);
    let bucketKey = '';
    const monthNames = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'Mei',
      'Jun',
      'Jul',
      'Ags',
      'Sep',
      'Okt',
      'Nov',
      'Des',
    ];
    if (period === ReportPeriod.DAILY) {
      bucketKey = `${d.getDate().toString().padStart(2, '0')}/${(
        d.getMonth() + 1
      )
        .toString()
        .padStart(2, '0')}`;
    } else if (period === ReportPeriod.WEEKLY) {
      const weekNum = Math.ceil(d.getDate() / 7);
      bucketKey = `Minggu ${weekNum} ${monthNames[d.getMonth()]}`;
    } else {
      bucketKey = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
    }

    const bucket = bucketMap.get(bucketKey);
    if (bucket) {
      bucket.revenue += order.total;
      bucket.transactions += 1;
    } else {
      bucketMap.set(bucketKey, {
        label: bucketKey,
        revenue: order.total,
        transactions: 1,
      });
    }
  }

  const topProducts = Array.from(productMap.values()).sort(
    (a, b) => b.quantity - a.quantity || b.revenue - a.revenue
  );

  const chartBuckets = Array.from(bucketMap.values());

  return {
    totalRevenue,
    totalDiscount,
    totalTax,
    totalHpp,
    grossProfit: totalRevenue - totalTax - totalHpp,
    totalTransactions: completedOrders.length,
    averageTicket:
      completedOrders.length > 0
        ? Math.round(totalRevenue / completedOrders.length)
        : 0,
    topProduct: topProducts[0] ?? null,
    topProducts,
    paymentBreakdown,
    chartBuckets,
  };
}

/** Hitung Laporan Keuangan Lengkap (Laba/Rugi, Neraca, Arus Kas) */
export function computeFinancialStatements(params: {
  orders: Order[];
  products: Product[];
  cashEntries: CashDrawerEntry[];
  adjustments: AdjustmentJournalEntry[];
  activeShift: ShiftRecord | null;
}) {
  const completed = params.orders.filter((o) => o.status === OrderStatus.COMPLETED);
  const refundedOrVoid = params.orders.filter(
    (o) => o.status === OrderStatus.REFUNDED || o.status === OrderStatus.VOID
  );

  const grossSales = completed.reduce((s, o) => s + o.subtotal, 0);
  const totalDiscount = completed.reduce((s, o) => s + (o.discountAmount ?? 0), 0);
  const totalTax = completed.reduce((s, o) => s + (o.taxAmount ?? 0), 0);
  const netSales = completed.reduce((s, o) => s + o.total - (o.taxAmount ?? 0), 0);
  const refundTotal = refundedOrVoid
    .filter((o) => o.status === OrderStatus.REFUNDED)
    .reduce((s, o) => s + o.total, 0);

  const buyMap = new Map(params.products.map((p) => [p.id, p.buyPrice ?? 0]));
  const salesHpp = completed.reduce((sum, o) => {
    if (typeof o.totalHpp === 'number') return sum + o.totalHpp;
    return (
      sum +
      o.items.reduce(
        (s2, it) => s2 + (it.unitCostFifo ?? buyMap.get(it.productId) ?? 0) * it.quantity,
        0
      )
    );
  }, 0);

  const adjustmentIncome = params.adjustments
    .filter((a) => a.type === 'INCOME')
    .reduce((s, a) => s + a.amount, 0);
  const adjustmentExpense = params.adjustments
    .filter((a) => a.type === 'EXPENSE')
    .reduce((s, a) => s + a.amount, 0);
  const cogsCorrection = params.adjustments
    .filter((a) => a.type === 'COGS_CORRECTION')
    .reduce((s, a) => s + a.amount, 0);

  const totalHpp = Math.max(0, salesHpp + cogsCorrection);
  const grossProfit = netSales - totalHpp;
  const netProfit = grossProfit + adjustmentIncome - adjustmentExpense;

  // Nilai Persediaan FIFO saat ini
  const inventoryValuation = params.products.reduce((sum, p) => {
    if (p.stockBatches && p.stockBatches.length > 0) {
      return (
        sum +
        p.stockBatches.reduce((sb, b) => sb + b.qtyRemaining * b.unitCost, 0)
      );
    }
    return sum + (p.stock ?? 0) * (p.buyPrice ?? 0);
  }, 0);

  const cashInEntries = params.cashEntries
    .filter((e) => e.type === 'IN')
    .reduce((s, e) => s + e.amount, 0);
  const cashOutEntries = params.cashEntries
    .filter((e) => e.type === 'OUT')
    .reduce((s, e) => s + e.amount, 0);

  const cashSales = completed
    .filter((o) => o.paymentMethod === PaymentMethod.CASH)
    .reduce((s, o) => s + o.total, 0);
  const nonCashSales = completed
    .filter((o) => o.paymentMethod !== PaymentMethod.CASH)
    .reduce((s, o) => s + o.total, 0);

  const openingCash = params.activeShift?.openingCash ?? 0;
  const cashOnHand = openingCash + cashSales + cashInEntries - cashOutEntries - refundTotal;
  const totalAssets = cashOnHand + nonCashSales + inventoryValuation;
  const taxPayable = totalTax;
  const ownerEquity = totalAssets - taxPayable;

  return {
    labaRugi: {
      grossSales,
      totalDiscount,
      refundTotal,
      netSales,
      totalHpp,
      grossProfit,
      adjustmentIncome,
      adjustmentExpense,
      netProfit,
      grossMarginPct: netSales > 0 ? Math.round((grossProfit / netSales) * 100) : 0,
    },
    neraca: {
      cashOnHand,
      nonCashReceivable: nonCashSales,
      inventoryValuation,
      totalAssets,
      taxPayable,
      ownerEquity,
    },
    arusKas: {
      cashInFromSales: cashSales + nonCashSales,
      cashInDrawer: cashInEntries,
      cashOutOperational: cashOutEntries + adjustmentExpense,
      cashOutRefund: refundTotal,
      netCashFlow:
        cashSales + nonCashSales + cashInEntries - cashOutEntries - adjustmentExpense - refundTotal,
    },
  };
}

/** Ekspor Katalog Produk ke CSV ramah Excel */
export function buildProductsCsv(products: Product[]): string {
  const header = ['SKU', 'Nama Produk', 'Kategori', 'Harga Beli', 'Harga Jual', 'Stok'];
  const escapeCell = (val: string | number) =>
    `"${String(val).replace(/"/g, '""')}"`;

  const rows = products.map((p) =>
    [p.sku, p.name, p.category, p.buyPrice ?? 0, p.price, p.stock ?? 0]
      .map(escapeCell)
      .join(',')
  );

  return '\uFEFF' + [header.map(escapeCell).join(','), ...rows].join('\n');
}

/** Impor Produk dari teks CSV (SKU,Nama,Kategori,Harga Beli,Harga Jual,Stok) */
export function parseProductsCsv(csvText: string): Array<Omit<Product, 'id'>> {
  const clean = csvText.replace(/^\uFEFF/, '').trim();
  if (!clean) return [];

  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuote = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuote && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuote = !inQuote;
        }
      } else if ((ch === ',' || ch === ';') && !inQuote) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const validCats = new Set<string>([
    ProductCategory.COFFEE,
    ProductCategory.NON_COFFEE,
    ProductCategory.SNACK,
    ProductCategory.DESSERT,
  ]);

  const imported: Array<Omit<Product, 'id'>> = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseLine(lines[i]);
    if (cols.length < 5) continue;
    const [skuRaw, nameRaw, catRaw, buyRaw, sellRaw, stockRaw] = cols;
    const name = nameRaw?.trim();
    const sellPrice = Number(String(sellRaw).replace(/\D/g, '')) || 0;
    if (!name || sellPrice <= 0) continue;

    const buyPrice = Number(String(buyRaw).replace(/\D/g, '')) || Math.round(sellPrice * 0.5);
    const stock = Number(String(stockRaw ?? '20').replace(/\D/g, '')) || 0;
    const category = (validCats.has(catRaw)
      ? catRaw
      : ProductCategory.SNACK) as Exclude<ProductCategory, ProductCategory.ALL>;
    const sku = skuRaw?.trim() || `SKU-${Date.now().toString().slice(-4)}-${i}`;
    const hasVariants =
      category === ProductCategory.COFFEE || category === ProductCategory.NON_COFFEE;

    imported.push({
      sku,
      name,
      category,
      buyPrice,
      price: sellPrice,
      description: `Produk impor CSV (${sku})`,
      hasVariants,
      illustrationKey: hasVariants ? 'kopi_susu' : 'croissant',
      isAvailable: stock > 0,
      stock,
      minStockAlert: 5,
      stockBatches:
        stock > 0
          ? [
              {
                id: `batch-csv-${Date.now()}-${i}`,
                productId: '',
                qtyRemaining: stock,
                unitCost: buyPrice,
                batchDate: new Date().toISOString(),
                note: 'Impor CSV',
              },
            ]
          : [],
    });
  }
  return imported;
}

export function buildTransactionsCsv(
  orders: Order[],
  watermark?: { userName: string; generatedAt: string }
): string {
  const header = [
    'No Invoice',
    'No Order',
    'Tanggal & Waktu',
    'Tipe Pesanan',
    'Pelanggan / Meja',
    'Menu',
    'Subtotal (Rp)',
    'Diskon (Rp)',
    'Pajak/Layanan (Rp)',
    'HPP FIFO (Rp)',
    'Total (Rp)',
    'Metode Bayar',
    'Status',
    'Kasir',
  ];

  const escapeCell = (val: string | number) => {
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = orders.map((order) => {
    const itemsSummary = order.items
      .map((i) => `${i.name} (${i.quantity}x)`)
      .join('; ');
    return [
      order.invoiceNumber || order.orderNumber,
      order.orderNumber,
      new Date(order.createdAt).toLocaleString('id-ID'),
      order.orderType,
      order.customerLabel,
      itemsSummary,
      order.subtotal,
      order.discountAmount ?? 0,
      (order.taxAmount ?? 0) + (order.serviceChargeAmount ?? 0),
      order.totalHpp ?? 0,
      order.total,
      order.paymentMethod || '-',
      order.status,
      order.cashierName,
    ]
      .map(escapeCell)
      .join(',');
  });

  const prefixLines: string[] = [];
  if (watermark) {
    prefixLines.push(
      `"RAHASIA - DIEKSPOR OLEH: ${watermark.userName} (${watermark.generatedAt})"`
    );
  }

  return (
    '\uFEFF' +
    [...prefixLines, header.map(escapeCell).join(','), ...rows].join('\n')
  );
}

export function buildReceiptShareText(
  order: Order,
  settings: StoreSettings = DEFAULT_STORE_SETTINGS
): string {
  const dateStr = new Date(order.createdAt).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const lines = [
    `*${settings.storeName}*`,
    settings.tagline,
    settings.address,
    '--------------------------------',
    `Invoice  : ${order.invoiceNumber || order.orderNumber}`,
    `No. Order: #${order.orderNumber}`,
    `Tanggal  : ${dateStr}`,
    `Pesanan  : ${order.orderType} (${order.customerLabel})`,
    `Kasir    : ${order.cashierName}`,
    '--------------------------------',
    ...order.items.map((item) => {
      const variant = [
        item.size,
        item.temp,
        item.extraShot ? 'Extra Shot' : null,
      ]
        .filter(Boolean)
        .join(', ');
      return `${item.quantity}x ${item.name}${variant ? ` (${variant})` : ''} = ${formatRupiah(item.unitPrice * item.quantity)}${item.notes ? `\n   _Catatan: ${item.notes}_` : ''}`;
    }),
    '--------------------------------',
    `Subtotal : ${formatRupiah(order.subtotal)}`,
  ];

  if (order.discountAmount && order.discountAmount > 0) {
    lines.push(
      `Diskon${order.discountLabel ? ` (${order.discountLabel})` : ''} : -${formatRupiah(order.discountAmount)}`
    );
  }
  if (order.serviceChargeAmount && order.serviceChargeAmount > 0) {
    lines.push(`Layanan  : ${formatRupiah(order.serviceChargeAmount)}`);
  }
  if (order.taxAmount && order.taxAmount > 0) {
    lines.push(`Pajak    : ${formatRupiah(order.taxAmount)}`);
  }

  lines.push(`*TOTAL   : ${formatRupiah(order.total)}*`);
  if (order.paymentMethod === PaymentMethod.SPLIT && order.paymentSplits?.length) {
    for (const sp of order.paymentSplits) {
      lines.push(`Bayar (${sp.method}) : ${formatRupiah(sp.amount)}`);
    }
  } else {
    lines.push(
      `Bayar (${order.paymentMethod || '-'}) : ${formatRupiah(order.cashReceived ?? order.total)}`
    );
  }
  if (order.changeAmount !== undefined && order.changeAmount > 0) {
    lines.push(`Kembalian : ${formatRupiah(order.changeAmount)}`);
  }
  if (order.pointsEarned && order.pointsEarned > 0) {
    lines.push(`Poin Didapat : +${order.pointsEarned} Poin`);
  }
  lines.push('--------------------------------');
  lines.push(settings.receiptFooter);

  return lines.join('\n');
}
