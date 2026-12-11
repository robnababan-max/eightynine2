import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Copy,
  Edit3,
  History,
  Lock,
  PackageCheck,
  PackagePlus,
  PackageX,
  Plus,
  QrCode,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { usePosStore } from '../../store/usePosStore';
import { Product, ProductCategory } from '../../types/pos';
import {
  buildProductsCsv,
  canManageInventoryAndPromos,
  formatRupiah,
  isProductOrderable,
  parseProductsCsv,
} from '../../utils/posLogic';
import { ProductIllustration } from '../ProductIllustration';
import { ConfirmDialog } from '../pos/ConfirmDialog';
import { ManagerPinModal } from '../pos/ManagerPinModal';
import { ProductFormModal } from './ProductFormModal';

const FILTER_CATEGORIES: ProductCategory[] = [
  ProductCategory.ALL,
  ProductCategory.COFFEE,
  ProductCategory.NON_COFFEE,
  ProductCategory.SNACK,
  ProductCategory.DESSERT,
];

/**
 * Halaman Manajemen Produk, Stok FIFO, Mutasi Stok & Impor/Ekspor CSV.
 */
export const MenuManageView: React.FC = () => {
  const currentUser = usePosStore((s) => s.currentUser);
  const menuItems = usePosStore((s) =>
    s.isTrainingMode ? s.trainingMenuItems : s.menuItems
  );
  const stockMovements = usePosStore((s) =>
    s.isTrainingMode ? s.trainingStockMovements : s.stockMovements
  );
  const storeSettings = usePosStore((s) => s.storeSettings);
  const toggleProductAvailability = usePosStore(
    (s) => s.toggleProductAvailability
  );
  const addProduct = usePosStore((s) => s.addProduct);
  const deleteProduct = usePosStore((s) => s.deleteProduct);
  const setShowStoreSettingsModal = usePosStore(
    (s) => s.setShowStoreSettingsModal
  );
  const restockProductFifo = usePosStore((s) => s.restockProductFifo);
  const adjustProductStockWithAuth = usePosStore(
    (s) => s.adjustProductStockWithAuth
  );
  const importProductsFromCsv = usePosStore((s) => s.importProductsFromCsv);
  const pushToast = usePosStore((s) => s.pushToast);

  const canManage = canManageInventoryAndPromos(currentUser?.role);

  const [viewMode, setViewMode] = useState<'PRODUCTS' | 'MOVEMENTS'>('PRODUCTS');
  const [category, setCategory] = useState<ProductCategory>(
    ProductCategory.ALL
  );
  const [search, setSearch] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);

  // Modal Restock FIFO
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [restockQty, setRestockQty] = useState('10');
  const [restockUnitCost, setRestockUnitCost] = useState('10000');
  const [restockNote, setRestockNote] = useState('Pembelian stok supplier');

  // Modal Koreksi Stok (wajib PIN Manajer/Owner)
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjustNewStock, setAdjustNewStock] = useState('0');
  const [pendingAdjustPin, setPendingAdjustPin] = useState<{
    product: Product;
    newStock: number;
  } | null>(null);

  const csvFileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((item) => {
      const matchCat =
        category === ProductCategory.ALL || item.category === category;
      const matchQ =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [menuItems, category, search]);

  const lowStockProducts = useMemo(() => {
    return menuItems.filter(
      (m) => typeof m.stock === 'number' && m.stock <= (m.minStockAlert ?? 5)
    );
  }, [menuItems]);

  const availableCount = menuItems.filter((m) => isProductOrderable(m)).length;

  const handleDuplicate = (product: Product) => {
    addProduct({
      ...product,
      sku: `${product.sku}-COPY`,
      name: `${product.name} (Copy)`,
      isPopular: false,
    });
  };

  const handleExportProductsCsv = () => {
    const csv = buildProductsCsv(menuItems);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Produk-Kasir-UMKM-Pro-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    pushToast('success', 'Katalog produk berhasil diekspor ke CSV!');
  };

  const handleImportProductsCsv = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseProductsCsv(text);
      if (parsed.length === 0) {
        pushToast(
          'error',
          'Format CSV tidak terbaca. Gunakan kolom: SKU, Nama Produk, Kategori, Harga Beli, Harga Jual, Stok.'
        );
      } else {
        importProductsFromCsv(parsed);
      }
    } catch {
      pushToast('error', 'Gagal membaca file CSV.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmitRestock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;
    const qty = Math.max(1, Number(restockQty) || 0);
    const cost = Math.max(0, Number(restockUnitCost.replace(/\D/g, '')) || 0);
    restockProductFifo(restockTarget.id, qty, cost, restockNote);
    setRestockTarget(null);
  };

  return (
    <div className="h-full overflow-y-auto warm-scroll p-3 sm:p-4 lg:p-6 pb-24 lg:pb-6">
      <div className="max-w-6xl mx-auto space-y-4 sm:space-y-5">
        {/* Header & Tombol Utama */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#3E2723]">
              Produk, Inventaris FIFO & Stok
            </h1>
            <p className="text-xs sm:text-sm text-[#6D4C41] mt-0.5">
              Kelola SKU, harga beli/jual, stok masuk batch FIFO, koreksi stok, serta impor/ekspor CSV.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setIsFormOpen(true);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-display font-bold text-sm inline-flex items-center gap-2 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Produk</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportProductsCsv}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#FFFBF5] hover:bg-[#FBF1E4] border border-[#D7C0A5] text-[#3E2723] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowDownToLine className="w-4 h-4 text-[#6F4E37]" />
              <span>Ekspor CSV</span>
            </button>

            {canManage && (
              <>
                <input
                  ref={csvFileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleImportProductsCsv}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => csvFileInputRef.current?.click()}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#FFFBF5] hover:bg-[#FBF1E4] border border-[#D7C0A5] text-[#3E2723] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowUpFromLine className="w-4 h-4 text-[#6F4E37]" />
                  <span>Impor CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowStoreSettingsModal(true)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#FFFBF5] hover:bg-[#FBF1E4] border border-[#D7C0A5] text-[#3E2723] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-[#6F4E37]" />
                  <span>Toko, Pajak & QRIS</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Info Hak Akses untuk Role Kasir */}
        {!canManage && (
          <div className="p-3.5 rounded-2xl bg-[#FEF3C7] border border-[#F59E0B]/40 flex items-center gap-2.5 text-xs font-bold text-[#92400E]">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              Mode Lihat Saja (Hak Akses Kasir): Penambahan produk, edit harga, koreksi stok, dan impor CSV khusus untuk Manajer atau Owner.
            </span>
          </div>
        )}

        {/* Peringatan Stok Menipis */}
        {lowStockProducts.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-[#FFF5F5] border border-[#E53935]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-[#B71C1C]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>
                Peringatan Stok Menipis ({lowStockProducts.length} produk):{' '}
                {lowStockProducts
                  .slice(0, 4)
                  .map((p) => `${p.name} (${p.stock ?? 0})`)
                  .join(', ')}
                {lowStockProducts.length > 4 ? '...' : ''}
              </span>
            </div>
          </div>
        )}

        {/* Ringkasan & Switch Mode Produk / Riwayat Mutasi Stok */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
          <div className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-3 sm:p-4">
            <div className="text-[11px] sm:text-xs font-bold text-[#6D4C41]">
              Total Produk
            </div>
            <div className="font-display font-extrabold text-xl sm:text-2xl text-[#3E2723] font-mono-num mt-0.5">
              {menuItems.length}
            </div>
          </div>
          <div className="bg-[#E8F5E9]/80 border border-[#4CAF50]/35 rounded-2xl p-3 sm:p-4">
            <div className="text-[11px] sm:text-xs font-bold text-[#1B5E20]">
              Siap Dijual
            </div>
            <div className="font-display font-extrabold text-xl sm:text-2xl text-[#1B5E20] font-mono-num mt-0.5">
              {availableCount}
            </div>
          </div>
          <div className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-3 sm:p-4">
            <div className="text-[11px] sm:text-xs font-bold text-[#6D4C41]">
              Stok Menipis
            </div>
            <div className="font-display font-extrabold text-xl sm:text-2xl text-[#E53935] font-mono-num mt-0.5">
              {lowStockProducts.length}
            </div>
          </div>
          <div className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-3 sm:p-4">
            <div className="text-[11px] sm:text-xs font-bold text-[#6D4C41]">
              Pajak Toko
            </div>
            <div className="font-display font-bold text-sm sm:text-base text-[#3E2723] mt-1 leading-tight">
              {storeSettings.taxEnabled
                ? `PPN ${storeSettings.taxRatePercent}%`
                : 'Tanpa Pajak'}
            </div>
          </div>
        </div>

        {/* Tab Switcher: Daftar Produk vs Riwayat Mutasi Stok */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 bg-[#FFFBF5] p-1 rounded-xl border border-[#E5D1B8]">
            <button
              type="button"
              onClick={() => setViewMode('PRODUCTS')}
              className={`min-h-[42px] px-4 rounded-lg text-xs sm:text-sm font-bold cursor-pointer ${
                viewMode === 'PRODUCTS'
                  ? 'bg-[#6F4E37] text-white'
                  : 'text-[#5D4037] hover:bg-[#F5E6D3]'
              }`}
            >
              Katalog Produk ({menuItems.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('MOVEMENTS')}
              className={`min-h-[42px] px-4 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'MOVEMENTS'
                  ? 'bg-[#6F4E37] text-white'
                  : 'text-[#5D4037] hover:bg-[#F5E6D3]'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Riwayat Mutasi Stok ({stockMovements.length})</span>
            </button>
          </div>
        </div>

        {viewMode === 'PRODUCTS' ? (
          <>
            {/* Filter Kategori & Cari Nama / SKU */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                {FILTER_CATEGORIES.map((cat) => {
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#6F4E37] border-[#6F4E37] text-white'
                          : 'bg-[#FFFBF5] border-[#E5D1B8] text-[#5D4037] hover:bg-[#FBF1E4]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama / SKU / barcode..."
                  aria-label="Cari produk di kelola produk"
                  className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-[#FFFBF5] border border-[#E5D1B8] text-sm text-[#3E2723]"
                />
              </div>
            </div>

            {/* Daftar Produk */}
            {menuItems.length === 0 ? (
              <div className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-8 text-center space-y-3">
                <h2 className="font-display font-bold text-lg text-[#3E2723]">
                  Katalog Produk Masih Kosong
                </h2>
                <p className="text-sm text-[#6D4C41] max-w-md mx-auto">
                  Tambahkan menu atau barang dagangan Anda secara manual, impor lewat file CSV, dan lengkapi foto QRIS toko Anda.
                </p>
                {canManage && (
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProduct(null);
                        setIsFormOpen(true);
                      }}
                      className="min-h-[44px] px-5 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-display font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tambah Produk Pertama</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowStoreSettingsModal(true)}
                      className="min-h-[44px] px-4 rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
                    >
                      <QrCode className="w-4 h-4" />
                      <span>Upload Foto QRIS Toko</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filtered.map((item) => {
                const orderable = isProductOrderable(item);
                const isLow =
                  typeof item.stock === 'number' &&
                  item.stock <= (item.minStockAlert ?? 5);
                const margin = item.price - (item.buyPrice ?? 0);

                return (
                  <div
                    key={item.id}
                    className={`bg-[#FFFBF5] border rounded-2xl p-3.5 flex flex-col gap-3 transition-opacity ${
                      orderable
                        ? 'border-[#E5D1B8]'
                        : 'border-[#E53935]/40 bg-[#FFF5F5]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-18 h-16 rounded-xl overflow-hidden bg-[#EFE0CE] shrink-0 border border-[#E5D1B8]">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ProductIllustration
                            illustrationKey={item.illustrationKey}
                            category={item.category}
                            name={item.name}
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold">
                          <span className="text-[#8D6E63] font-mono-num">
                            {item.sku}
                          </span>
                          <span className="text-[#6D4C41]">· {item.category}</span>
                          {typeof item.stock === 'number' && (
                            <span
                              className={`font-mono-num ${
                                isLow ? 'text-[#E53935]' : 'text-[#2E7D32]'
                              }`}
                            >
                              · Stok: {item.stock}
                              {item.stockBatches && item.stockBatches.length > 0
                                ? ` (${item.stockBatches.length} batch FIFO)`
                                : ''}
                            </span>
                          )}
                        </div>
                        <h3 className="font-display font-bold text-sm sm:text-base text-[#3E2723] truncate">
                          {item.name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs font-mono-num">
                          <span className="font-extrabold text-[#6F4E37]">
                            Jual: {formatRupiah(item.price)}
                          </span>
                          <span className="text-[#8D6E63]">
                            Modal: {formatRupiah(item.buyPrice ?? 0)}
                          </span>
                          <span className="text-[#2E7D32] font-bold">
                            (+{formatRupiah(margin)})
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Aksi Stok & Edit */}
                    <div className="pt-2.5 border-t border-[#E5D1B8]/70 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => toggleProductAvailability(item.id)}
                              className={`min-h-[38px] px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 border cursor-pointer ${
                                orderable
                                  ? 'bg-[#E8F5E9] border-[#4CAF50]/40 text-[#1B5E20]'
                                  : 'bg-[#FFEBEE] border-[#E53935]/40 text-[#B71C1C]'
                              }`}
                            >
                              {orderable ? (
                                <>
                                  <PackageCheck className="w-3.5 h-3.5" />
                                  <span>Ada</span>
                                </>
                              ) : (
                                <>
                                  <PackageX className="w-3.5 h-3.5" />
                                  <span>Habis</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setRestockTarget(item);
                                setRestockQty('10');
                                setRestockUnitCost(String(item.buyPrice ?? 0));
                                setRestockNote('Pembelian batch baru');
                              }}
                              className="min-h-[38px] px-2.5 rounded-lg bg-[#E8F5E9] hover:bg-[#C8E6C9] border border-[#4CAF50]/40 text-[#1B5E20] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <PackagePlus className="w-3.5 h-3.5" />
                              <span>+ Stok FIFO</span>
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setAdjustTarget(item);
                            setAdjustNewStock(String(item.stock ?? 0));
                          }}
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#F59E0B]/40 text-[#92400E] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Koreksi</span>
                        </button>
                      </div>

                      {canManage && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(item);
                              setIsFormOpen(true);
                            }}
                            aria-label={`Edit ${item.name}`}
                            className="min-h-[38px] min-w-[38px] rounded-lg bg-[#F5E6D3]/70 hover:bg-[#F5E6D3] text-[#6F4E37] flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(item)}
                            aria-label={`Duplikat ${item.name}`}
                            className="min-h-[38px] min-w-[38px] rounded-lg bg-[#F5E6D3]/70 hover:bg-[#F5E6D3] text-[#6F4E37] flex items-center justify-center cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setProductToDelete(item)}
                            aria-label={`Hapus ${item.name}`}
                            className="min-h-[38px] min-w-[38px] rounded-lg bg-[#FFEBEE] hover:bg-[#E53935] text-[#C62828] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </>
        ) : (
          /* Riwayat Mutasi Stok (IN / OUT / ADJUSTMENT / REFUND) */
          <div className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="font-display font-bold text-base text-[#3E2723]">
              Riwayat Mutasi Stok & Batch FIFO
            </h2>
            {stockMovements.length === 0 ? (
              <p className="text-sm text-[#6D4C41]">
                Belum ada mutasi stok tercatat. Transaksi kasir, restock FIFO, dan koreksi stok akan tercatat otomatis di sini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[#E5D1B8] text-xs font-bold text-[#6D4C41]">
                      <th className="py-2 pr-3">Waktu</th>
                      <th className="py-2 pr-3">SKU / Produk</th>
                      <th className="py-2 pr-3">Tipe</th>
                      <th className="py-2 pr-3 text-right">Qty</th>
                      <th className="py-2 pr-3 text-right">HPP Unit</th>
                      <th className="py-2 pr-3">Keterangan</th>
                      <th className="py-2">Pelaku</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F5E6D3]">
                    {stockMovements.map((m) => (
                      <tr key={m.id} className="hover:bg-[#FBF1E4]/50">
                        <td className="py-2.5 pr-3 font-mono-num text-xs text-[#6D4C41] whitespace-nowrap">
                          {new Date(m.createdAt).toLocaleString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-bold text-[#3E2723]">
                            {m.productName}
                          </div>
                          <div className="text-[11px] font-mono-num text-[#8D6E63]">
                            {m.sku}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-xs">
                          <span
                            className={
                              m.type === 'IN' || m.type === 'REFUND'
                                ? 'text-[#2E7D32]'
                                : m.type === 'OUT'
                                  ? 'text-[#6F4E37]'
                                  : 'text-[#D97706]'
                            }
                          >
                            {m.type}
                          </span>
                        </td>
                        <td
                          className={`py-2.5 pr-3 text-right font-mono-num font-bold ${
                            m.qty >= 0 ? 'text-[#2E7D32]' : 'text-[#C62828]'
                          }`}
                        >
                          {m.qty > 0 ? `+${m.qty}` : m.qty}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono-num text-xs">
                          {formatRupiah(m.unitCost)}
                        </td>
                        <td className="py-2.5 pr-3 text-xs text-[#5D4037]">
                          {m.reason || '-'}
                        </td>
                        <td className="py-2.5 text-xs font-semibold text-[#3E2723]">
                          {m.actorName}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Restock FIFO */}
      {restockTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#3E2723]/65 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitRestock}
            className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-md w-full overflow-hidden shadow-2xl animate-pop-in"
          >
            <div className="px-5 py-3.5 bg-[#F5E6D3]/80 border-b border-[#E5D1B8] flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-base text-[#3E2723]">
                  Tambah Stok Masuk (Batch FIFO)
                </h3>
                <p className="text-xs text-[#6D4C41]">{restockTarget.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white border border-[#E5D1B8] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#3E2723] mb-1">
                  Jumlah Stok Masuk (Unit) *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D7C0A5] font-mono-num font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#3E2723] mb-1">
                  Harga Beli per Unit Batch Ini (Rp) *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={(
                    Number(restockUnitCost.replace(/\D/g, '')) || 0
                  ).toLocaleString('id-ID')}
                  onChange={(e) =>
                    setRestockUnitCost(e.target.value.replace(/\D/g, ''))
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D7C0A5] font-mono-num font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#3E2723] mb-1">
                  Catatan / Supplier
                </label>
                <input
                  type="text"
                  value={restockNote}
                  onChange={(e) => setRestockNote(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-[#F5E6D3]/60 border-t border-[#E5D1B8] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[#D7C0A5] bg-white text-sm font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-bold text-sm cursor-pointer"
              >
                Simpan Batch FIFO
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Input Angka Koreksi Stok (sebelum verifikasi PIN) */}
      {adjustTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#3E2723]/65 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = Math.max(0, Number(adjustNewStock) || 0);
              setPendingAdjustPin({ product: adjustTarget, newStock: parsed });
              setAdjustTarget(null);
            }}
            className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-md w-full overflow-hidden shadow-2xl animate-pop-in"
          >
            <div className="px-5 py-3.5 bg-[#F5E6D3]/80 border-b border-[#E5D1B8] flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-base text-[#3E2723]">
                  Koreksi Stok Fisik (Stock Opname)
                </h3>
                <p className="text-xs text-[#6D4C41]">
                  {adjustTarget.name} (Stok sistem saat ini:{' '}
                  {adjustTarget.stock ?? 0})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white border border-[#E5D1B8] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <label className="block text-xs font-bold text-[#3E2723]">
                Jumlah Stok Fisik Sebenarnya *
              </label>
              <input
                type="number"
                min={0}
                required
                value={adjustNewStock}
                onChange={(e) => setAdjustNewStock(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-white border-2 border-[#D7C0A5] font-mono-num font-extrabold text-lg"
              />
              <p className="text-[11px] text-[#6D4C41]">
                Setelah klik lanjut, sistem meminta PIN Manajer/Owner dan alasan koreksi untuk dicatat ke Audit Log.
              </p>
            </div>
            <div className="px-5 py-3.5 bg-[#F5E6D3]/60 border-t border-[#E5D1B8] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[#D7C0A5] bg-white text-sm font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white font-bold text-sm cursor-pointer"
              >
                Lanjut Verifikasi PIN
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Otorisasi PIN Manajer untuk Koreksi Stok */}
      <ManagerPinModal
        isOpen={Boolean(pendingAdjustPin)}
        title="Otorisasi Koreksi Stok"
        description={
          pendingAdjustPin
            ? `Koreksi stok "${pendingAdjustPin.product.name}" dari ${pendingAdjustPin.product.stock ?? 0} menjadi ${pendingAdjustPin.newStock} unit.`
            : ''
        }
        actionName="STOCK_ADJUSTMENT"
        recordId={pendingAdjustPin?.product.id}
        reasonPlaceholder="Contoh: Hasil stock opname / barang kedaluwarsa"
        onClose={() => setPendingAdjustPin(null)}
        onAuthorized={({ authorizedBy, reason }) => {
          if (pendingAdjustPin) {
            adjustProductStockWithAuth(
              pendingAdjustPin.product.id,
              pendingAdjustPin.newStock,
              reason,
              authorizedBy
            );
          }
          setPendingAdjustPin(null);
        }}
      />

      {/* Modal Tambah / Edit Produk */}
      <ProductFormModal
        isOpen={isFormOpen}
        editingProduct={editingProduct}
        onClose={() => {
          setIsFormOpen(false);
          setEditingProduct(null);
        }}
      />

      {/* Konfirmasi Hapus Produk */}
      <ConfirmDialog
        isOpen={Boolean(productToDelete)}
        title={`Hapus Produk "${productToDelete?.name}"?`}
        description="Produk akan dihapus dari katalog kasir. Riwayat transaksi lama tetap aman tersimpan."
        confirmLabel="Ya, Hapus Produk"
        cancelLabel="Batal"
        onCancel={() => setProductToDelete(null)}
        onConfirm={() => {
          if (productToDelete) {
            deleteProduct(productToDelete.id);
          }
          setProductToDelete(null);
        }}
      />
    </div>
  );
};
