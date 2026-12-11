import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateSalesReport,
  buildProductsCsv,
  buildReceiptShareText,
  buildTransactionsCsv,
  calculateCartItemPrice,
  calculateCartSummary,
  calculateChange,
  calculateLoyaltyPointsEarned,
  calculateShiftSummary,
  calculateShiftVariance,
  computeFinancialStatements,
  consumeFifoStock,
  deductMenuStock,
  DEFAULT_STORE_SETTINGS,
  evaluatePromoForCart,
  formatRupiah,
  generateMonthlyInvoiceNumber,
  generateOrderNumber,
  generateQrisPayload,
  isOwnerRole,
  isProductOrderable,
  parseProductsCsv,
  sanitizeBankAccounts,
  validatePaymentAllocation,
} from './posLogic';
import {
  CartItem,
  CashDrawerEntry,
  DrinkSize,
  Order,
  OrderStatus,
  OrderType,
  PaymentMethod,
  Product,
  ProductCategory,
  Promo,
  ReportPeriod,
  ShiftRecord,
} from '../types/pos';

test('formatRupiah formats positive, zero, and negative amounts cleanly', () => {
  assert.equal(formatRupiah(25000), 'Rp 25.000');
  assert.equal(formatRupiah(0), 'Rp 0');
  assert.equal(formatRupiah(1500000), 'Rp 1.500.000');
  assert.equal(formatRupiah(-5000), '-Rp 5.000');
});

test('calculateCartItemPrice applies Large surcharge and Extra Shot accurately', () => {
  assert.equal(calculateCartItemPrice(24000, DrinkSize.REGULAR, false), 24000);
  assert.equal(calculateCartItemPrice(24000, DrinkSize.LARGE, false), 29000);
  assert.equal(calculateCartItemPrice(24000, DrinkSize.LARGE, true), 34000);
});

test('consumeFifoStock deducts oldest batches first and computes exact FIFO COGS', () => {
  const batches = [
    {
      id: 'b2',
      productId: 'p1',
      qtyRemaining: 10,
      unitCost: 12000,
      batchDate: '2026-12-05T08:00:00.000Z',
    },
    {
      id: 'b1',
      productId: 'p1',
      qtyRemaining: 5,
      unitCost: 10000,
      batchDate: '2026-12-01T08:00:00.000Z',
    },
  ];

  // Take 7 units -> 5 from b1 (5*10000=50000) + 2 from b2 (2*12000=24000) = 74000
  const res = consumeFifoStock(batches, 7, 11000);
  assert.equal(res.totalCost, 74000);
  assert.equal(res.updatedBatches.length, 1);
  assert.equal(res.updatedBatches[0].id, 'b2');
  assert.equal(res.updatedBatches[0].qtyRemaining, 8);
});

test('validatePaymentAllocation rejects insufficient split or single payments', () => {
  const bad = validatePaymentAllocation(50000, [
    { method: PaymentMethod.CASH, amount: 20000 },
    { method: PaymentMethod.QRIS, amount: 25000 },
  ]);
  assert.equal(bad.valid, false);
  assert.equal(bad.shortfall, 5000);

  const good = validatePaymentAllocation(50000, [
    { method: PaymentMethod.CASH, amount: 30000 },
    { method: PaymentMethod.QRIS, amount: 25000 },
  ]);
  assert.equal(good.valid, true);
  assert.equal(good.change, 5000);
});

test('calculateCartSummary totals item counts, discounts, service charge, and tax', () => {
  const items: CartItem[] = [
    {
      cartItemId: '1',
      productId: 'p1',
      name: 'Kopi Susu',
      category: ProductCategory.COFFEE,
      basePrice: 24000,
      unitPrice: 29000,
      quantity: 2,
    },
    {
      cartItemId: '2',
      productId: 'p2',
      name: 'Butter Croissant',
      category: ProductCategory.SNACK,
      basePrice: 25000,
      unitPrice: 25000,
      quantity: 1,
    },
  ];

  const base = calculateCartSummary(items);
  assert.equal(base.subtotal, 83000);
  assert.equal(base.total, 83000);
  assert.equal(base.itemCount, 3);

  const discountedAndTaxed = calculateCartSummary(
    items,
    { type: 'PERCENT', value: 10, label: 'Promo 10%' },
    {
      ...DEFAULT_STORE_SETTINGS,
      taxEnabled: true,
      taxRatePercent: 10,
      serviceChargeEnabled: true,
      serviceChargePercent: 5,
    }
  );
  assert.equal(discountedAndTaxed.discountAmount, 8300);
  assert.equal(discountedAndTaxed.serviceChargeAmount, 3735);
  assert.equal(discountedAndTaxed.taxAmount, 7844);
  assert.equal(discountedAndTaxed.total, 86279);
});

test('isProductOrderable and deductMenuStock manage menu availability and stock counts', () => {
  const products: Product[] = [
    {
      id: 'p1',
      sku: 'SKU-01',
      name: 'Es Kopi Pandan',
      category: ProductCategory.COFFEE,
      buyPrice: 10000,
      price: 26000,
      description: 'Kopi pandan',
      hasVariants: true,
      illustrationKey: 'kopi_susu',
      isAvailable: true,
      stock: 3,
    },
    {
      id: 'p2',
      sku: 'SKU-02',
      name: 'Croissant',
      category: ProductCategory.SNACK,
      buyPrice: 11000,
      price: 25000,
      description: 'Croissant',
      hasVariants: false,
      illustrationKey: 'croissant',
      isAvailable: false,
    },
  ];

  assert.equal(isProductOrderable(products[0]), true);
  assert.equal(isProductOrderable(products[1]), false);

  const updated = deductMenuStock(products, [
    {
      cartItemId: 'c1',
      productId: 'p1',
      name: 'Es Kopi Pandan',
      category: ProductCategory.COFFEE,
      basePrice: 26000,
      unitPrice: 26000,
      quantity: 3,
    },
  ]);

  assert.equal(updated[0].stock, 0);
  assert.equal(isProductOrderable(updated[0]), false);
});

test('evaluatePromoForCart handles BOGO and time-based promos', () => {
  const products: Product[] = [
    {
      id: 'p1',
      sku: 'SKU-01',
      name: 'Kopi Susu',
      category: ProductCategory.COFFEE,
      buyPrice: 9000,
      price: 24000,
      description: 'Kopi',
      hasVariants: true,
      illustrationKey: 'kopi_susu',
      stock: 20,
    },
  ];
  const cartItems: CartItem[] = [
    {
      cartItemId: 'c1',
      productId: 'p1',
      name: 'Kopi Susu',
      category: ProductCategory.COFFEE,
      basePrice: 24000,
      unitPrice: 24000,
      quantity: 1,
    },
  ];
  const bogo: Promo = {
    id: 'pr1',
    name: 'BOGO Kopi',
    type: 'BOGO',
    value: 0,
    buyProductId: 'p1',
    rewardProductId: 'p1',
    isActive: true,
    startTime: '08:00',
    endTime: '22:00',
    createdAt: new Date().toISOString(),
  };

  const noon = new Date('2026-12-10T12:00:00');
  const resActive = evaluatePromoForCart(bogo, cartItems, products, noon);
  assert.equal(resActive.eligible, true);
  assert.equal(resActive.bonusProduct?.unitPrice, 0);

  const midnight = new Date('2026-12-10T23:30:00');
  const resLate = evaluatePromoForCart(bogo, cartItems, products, midnight);
  assert.equal(resLate.eligible, false);
});

test('CSV export & import roundtrip preserves SKU, buyPrice, sellPrice, and stock', () => {
  const sample: Product[] = [
    {
      id: 'p1',
      sku: '8901001',
      name: 'Kopi Susu Gula Aren',
      category: ProductCategory.COFFEE,
      buyPrice: 9500,
      price: 24000,
      description: 'Kopi',
      hasVariants: true,
      illustrationKey: 'kopi_susu',
      stock: 42,
    },
  ];
  const csv = buildProductsCsv(sample);
  const parsed = parseProductsCsv(csv);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].sku, '8901001');
  assert.equal(parsed[0].buyPrice, 9500);
  assert.equal(parsed[0].price, 24000);
  assert.equal(parsed[0].stock, 42);
});

test('generateMonthlyInvoiceNumber and loyalty points work accurately', () => {
  const inv = generateMonthlyInvoiceNumber(12, new Date('2026-12-10T10:00:00Z'));
  assert.equal(inv.invoiceNumber, 'INV-202612-0012');
  assert.equal(inv.monthKey, '202612');
  assert.equal(calculateLoyaltyPointsEarned(75000), 7);
});

test('calculateChange handles exact, overpaid, and insufficient cash', () => {
  assert.deepEqual(calculateChange(48000, 50000), {
    change: 2000,
    isSufficient: true,
    shortfall: 0,
  });
  assert.deepEqual(calculateChange(48000, 30000), {
    change: 0,
    isSufficient: false,
    shortfall: 18000,
  });
});

test('generateOrderNumber and generateQrisPayload format deterministic identifiers', () => {
  assert.equal(generateOrderNumber(1), '89-001');
  const qris = generateQrisPayload('89-007', 54000);
  assert.ok(qris.includes('KASIR_UMKM_PRO'));
  assert.ok(qris.includes('54000'));
});

test('calculateShiftSummary includes cash drawer entries, split bill, and transfer sales', () => {
  const shift: ShiftRecord = {
    id: 'shift-1',
    cashierName: 'Rani',
    openedAt: '2026-12-10T08:00:00.000Z',
    openingCash: 300000,
    expectedCash: 300000,
    totalCashSales: 0,
    totalQrisSales: 0,
    totalDebitSales: 0,
    totalTransactions: 0,
    status: 'OPEN',
  };

  const orders: Order[] = [
    {
      id: 'o1',
      orderNumber: '89-001',
      createdAt: '2026-12-10T09:00:00.000Z',
      updatedAt: '2026-12-10T09:00:00.000Z',
      orderType: OrderType.DINE_IN,
      customerLabel: 'Meja 01',
      items: [],
      subtotal: 50000,
      total: 50000,
      status: OrderStatus.COMPLETED,
      paymentMethod: PaymentMethod.SPLIT,
      paymentSplits: [
        { method: PaymentMethod.CASH, amount: 20000 },
        { method: PaymentMethod.QRIS, amount: 30000 },
      ],
      cashierName: 'Rani',
      shiftId: 'shift-1',
    },
  ];

  const entries: CashDrawerEntry[] = [
    {
      id: 'ce1',
      shiftId: 'shift-1',
      type: 'OUT',
      amount: 10000,
      note: 'Beli es batu',
      createdAt: '2026-12-10T09:45:00.000Z',
    },
  ];

  const summary = calculateShiftSummary(shift, orders, entries);
  assert.equal(summary.totalCashSales, 20000);
  assert.equal(summary.totalQrisSales, 30000);
  assert.equal(summary.expectedCash, 310000);
  assert.equal(calculateShiftVariance(summary.expectedCash, 308000), -2000);
});

test('computeFinancialStatements computes Laba/Rugi, Neraca, and Arus Kas accurately', () => {
  const orders: Order[] = [
    {
      id: '1',
      orderNumber: '89-001',
      invoiceNumber: 'INV-202612-0001',
      createdAt: '2026-12-10T08:00:00.000Z',
      updatedAt: '2026-12-10T08:00:00.000Z',
      orderType: OrderType.DINE_IN,
      customerLabel: 'Meja 01',
      items: [],
      subtotal: 100000,
      total: 100000,
      totalHpp: 40000,
      status: OrderStatus.COMPLETED,
      paymentMethod: PaymentMethod.CASH,
      cashierName: 'Rani',
    },
  ];
  const st = computeFinancialStatements({
    orders,
    products: [],
    cashEntries: [],
    adjustments: [
      {
        id: 'adj1',
        type: 'EXPENSE',
        amount: 15000,
        reason: 'Biaya listrik harian',
        authorizedBy: 'Owner',
        createdAt: '2026-12-10T10:00:00.000Z',
      },
    ],
    activeShift: null,
  });
  assert.equal(st.labaRugi.netSales, 100000);
  assert.equal(st.labaRugi.totalHpp, 40000);
  assert.equal(st.labaRugi.grossProfit, 60000);
  assert.equal(st.labaRugi.netProfit, 45000);
  assert.equal(st.neraca.cashOnHand, 100000);
  assert.equal(DEFAULT_STORE_SETTINGS.qrisImageUrl, '');
});

test('aggregateSalesReport, buildTransactionsCsv, and buildReceiptShareText include watermark and invoice', () => {
  const orders: Order[] = [
    {
      id: '1',
      orderNumber: '89-001',
      invoiceNumber: 'INV-202612-0001',
      createdAt: '2026-12-10T08:00:00.000Z',
      updatedAt: '2026-12-10T08:00:00.000Z',
      orderType: OrderType.DINE_IN,
      customerLabel: 'Meja 01',
      items: [
        {
          cartItemId: 'c1',
          productId: 'p1',
          name: 'Kopi Susu',
          category: ProductCategory.COFFEE,
          basePrice: 24000,
          unitPrice: 24000,
          unitCostFifo: 9500,
          quantity: 3,
        },
      ],
      subtotal: 72000,
      discountAmount: 7200,
      discountLabel: 'Promo 10%',
      taxAmount: 6480,
      total: 71280,
      totalHpp: 28500,
      status: OrderStatus.COMPLETED,
      paymentMethod: PaymentMethod.QRIS,
      cashierName: 'Rani',
    },
  ];

  const report = aggregateSalesReport(orders, ReportPeriod.DAILY);
  assert.equal(report.totalRevenue, 71280);
  assert.equal(report.totalHpp, 28500);

  const csv = buildTransactionsCsv(orders, {
    userName: 'Owner Budi',
    generatedAt: '10/12/2026',
  });
  assert.ok(csv.includes('RAHASIA'));
  assert.ok(csv.includes('INV-202612-0001'));

  const shareText = buildReceiptShareText(orders[0]);
  assert.ok(shareText.includes('Kasir UMKM Pro'));
  assert.ok(shareText.includes('INV-202612-0001'));
});

test('isOwnerRole and sanitizeBankAccounts enforce Owner-only RBAC and clean bank data', () => {
  assert.equal(isOwnerRole('OWNER'), true);
  assert.equal(isOwnerRole('ADMIN'), true);
  assert.equal(isOwnerRole('MANAGER'), false);
  assert.equal(isOwnerRole('KASIR'), false);
  assert.equal(isOwnerRole(undefined), false);

  const cleaned = sanitizeBankAccounts([
    { id: '1', bankName: '  BCA ', accountNumber: ' 1234567890 ', accountHolder: ' Budi ' },
    { id: '2', bankName: 'Mandiri', accountNumber: '', accountHolder: 'Kosong' },
    { id: '3', bankName: '', accountNumber: '999', accountHolder: 'Kosong' },
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].bankName, 'BCA');
  assert.equal(cleaned[0].accountNumber, '1234567890');
  assert.equal(cleaned[0].accountHolder, 'Budi');
});
