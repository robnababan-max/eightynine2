import React, { useMemo, useState } from 'react';
import {
  Barcode,
  Coffee,
  Cookie,
  CupSoda,
  Croissant,
  LayoutGrid,
  Plus,
  QrCode,
  Search,
  X,
} from 'lucide-react';
import { usePosStore } from '../../store/usePosStore';
import { Product, ProductCategory } from '../../types/pos';
import { formatRupiah, isProductOrderable } from '../../utils/posLogic';
import { ProductIllustration } from '../ProductIllustration';
import { VariantModal } from './VariantModal';

const CATEGORY_TABS: Array<{
  id: ProductCategory;
  label: string;
  icon: React.ReactNode;
}> = [
  {
    id: ProductCategory.ALL,
    label: 'Semua',
    icon: <LayoutGrid className="w-4 h-4" />,
  },
  {
    id: ProductCategory.COFFEE,
    label: 'Coffee',
    icon: <Coffee className="w-4 h-4" />,
  },
  {
    id: ProductCategory.NON_COFFEE,
    label: 'Non-Coffee',
    icon: <CupSoda className="w-4 h-4" />,
  },
  {
    id: ProductCategory.SNACK,
    label: 'Snack',
    icon: <Croissant className="w-4 h-4" />,
  },
  {
    id: ProductCategory.DESSERT,
    label: 'Dessert',
    icon: <Cookie className="w-4 h-4" />,
  },
];

/**
 * Grid Menu Produk (Kolom Kiri 65%)
 * - Klik produk membuka dialog jumlah pesanan (dan varian bila ada) sebelum masuk keranjang.
 * - Pencarian instan berdasarkan Nama Produk, Kategori, atau Scan Barcode/SKU (tekan Enter untuk tambah cepat).
 */
export const MenuGrid: React.FC = () => {
  const menuItems = usePosStore((s) =>
    s.isTrainingMode ? s.trainingMenuItems : s.menuItems
  );
  const cart = usePosStore((s) =>
    s.isTrainingMode ? s.trainingDraftCart : s.draftCart
  );
  const addToCart = usePosStore((s) => s.addToCart);
  const setShowAddMenuModal = usePosStore((s) => s.setShowAddMenuModal);
  const setShowStoreSettingsModal = usePosStore(
    (s) => s.setShowStoreSettingsModal
  );
  const pushToast = usePosStore((s) => s.pushToast);

  const [selectedCategory, setSelectedCategory] = useState<ProductCategory>(
    ProductCategory.ALL
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeProductForOrder, setActiveProductForOrder] =
    useState<Product | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      const matchCat =
        selectedCategory === ProductCategory.ALL ||
        item.category === selectedCategory;
      const matchQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [menuItems, selectedCategory, searchQuery]);

  const triggerCardPulse = (productId: string) => {
    setJustAddedId(productId);
    setTimeout(() => {
      setJustAddedId((curr) => (curr === productId ? null : curr));
    }, 320);
  };

  const getRemainingStock = (product: Product): number | undefined => {
    if (typeof product.stock !== 'number') return undefined;
    const inCartCount = cart.items
      .filter((i) => i.productId === product.id)
      .reduce((sum, item) => sum + item.quantity, 0);
    return Math.max(0, product.stock - inCartCount);
  };

  const handleProductClick = (product: Product) => {
    if (!isProductOrderable(product)) {
      pushToast(
        'error',
        `Maaf, "${product.name}" sedang habis. Atur stoknya di tab Produk ya.`
      );
      return;
    }

    const rem = getRemainingStock(product);
    if (typeof rem === 'number' && rem <= 0) {
      pushToast(
        'warning',
        `Semua stok "${product.name}" (${product.stock} unit) sudah ada di keranjang.`
      );
      return;
    }

    setActiveProductForOrder(product);
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;

    const exactSku = menuItems.find((p) => p.sku.toLowerCase() === q);
    const target =
      exactSku || (filteredMenu.length === 1 ? filteredMenu[0] : undefined);
    if (target) {
      e.preventDefault();
      if (exactSku && !target.hasVariants && isProductOrderable(target)) {
        addToCart(target, { quantity: 1 });
        triggerCardPulse(target.id);
        setSearchQuery('');
      } else {
        handleProductClick(target);
        if (exactSku) {
          setSearchQuery('');
        }
      }
    }
  };

  const activeRemainingStock = activeProductForOrder
    ? getRemainingStock(activeProductForOrder)
    : undefined;

  return (
    <section
      data-tour="menu-area"
      aria-label="Daftar Produk Kasir UMKM Pro"
      className="flex flex-col h-full min-h-0"
    >
      {/* Bar Kategori, Pencarian SKU/Nama & Tambah Produk */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 sm:mb-4">
        <div
          role="tablist"
          aria-label="Kategori Produk"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0"
        >
          {CATEGORY_TABS.map((tab) => {
            const active = selectedCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(tab.id)}
                className={`min-h-[44px] px-2.5 xl:px-3 rounded-xl flex items-center gap-1.5 text-xs xl:text-[13px] font-bold border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#6F4E37] border-[#6F4E37] text-[#FFFBF5] shadow-sm'
                    : 'bg-[#FFFBF5] border-[#E5D1B8] text-[#5D4037] hover:bg-[#FBF1E4]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Input Cari Cepat / Scan Barcode + Tombol + Produk */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex-1 sm:w-48 xl:w-56">
            <Search className="w-4 h-4 text-[#8D6E63] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleBarcodeEnter}
              placeholder="Cari nama / scan SKU..."
              aria-label="Cari produk atau scan barcode SKU"
              className="w-full min-h-[44px] pl-9 pr-8 rounded-xl bg-[#FFFBF5] border border-[#E5D1B8] text-sm font-semibold text-[#3E2723] placeholder:text-[#9A7B6A] focus:outline-none focus:ring-2 focus:ring-[#6F4E37]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#6D4C41] hover:bg-[#F5E6D3]"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <Barcode
                className="w-4 h-4 text-[#9A7B6A] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowAddMenuModal(true)}
            title="Tambah produk baru langsung dari kasir"
            className="min-h-[44px] px-3 rounded-xl bg-[#A3B18A]/35 hover:bg-[#A3B18A]/55 border border-[#6E8254] text-[#1E2A16] font-bold text-xs sm:text-sm inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Produk</span>
          </button>
        </div>
      </div>

      {/* Grid Produk */}
      <div className="flex-1 overflow-y-auto warm-scroll pr-0.5 sm:pr-1 pb-32 lg:pb-2">
        {menuItems.length === 0 ? (
          <div className="h-full min-h-[300px] flex flex-col items-center justify-center bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-6 sm:p-8 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#F5E6D3] text-[#6F4E37] flex items-center justify-center mb-3">
              <Coffee className="w-7 h-7" />
            </div>
            <h3 className="font-display font-bold text-lg sm:text-xl text-[#3E2723]">
              Belum Ada Menu / Produk di Usaha Anda
            </h3>
            <p className="text-sm text-[#6D4C41] mt-1 max-w-md leading-relaxed">
              Mulai tambahkan produk dagangan Anda sendiri, atur stok awal, dan upload foto QRIS toko untuk langsung menerima transaksi.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowAddMenuModal(true)}
                className="min-h-[46px] px-5 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white text-sm font-display font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Produk Pertama</span>
              </button>
              <button
                type="button"
                onClick={() => setShowStoreSettingsModal(true)}
                className="min-h-[46px] px-5 rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                <span>Upload Foto QRIS & Info Toko</span>
              </button>
            </div>
          </div>
        ) : filteredMenu.length === 0 ? (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-8 text-center">
            <Coffee className="w-10 h-10 text-[#6F4E37]/50 mb-3" />
            <h3 className="font-display font-bold text-lg text-[#3E2723]">
              Produk tidak ditemukan
            </h3>
            <p className="text-sm text-[#6D4C41] mt-1">
              Coba nama atau kode SKU lain, atau tambahkan produk baru.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory(ProductCategory.ALL);
                  setSearchQuery('');
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#6F4E37] text-white text-sm font-bold cursor-pointer"
              >
                Tampilkan Semua Produk
              </button>
              <button
                type="button"
                onClick={() => setShowAddMenuModal(true)}
                className="min-h-[44px] px-5 rounded-xl bg-[#4CAF50] text-white text-sm font-bold cursor-pointer"
              >
                + Tambah Produk Baru
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
            {filteredMenu.map((product) => {
              const showPhoto =
                Boolean(product.imageUrl) && !failedImages[product.id];
              const isPulsing = justAddedId === product.id;
              const orderable = isProductOrderable(product);
              const lowStockThreshold = product.minStockAlert ?? 5;

              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => handleProductClick(product)}
                  title={
                    orderable
                      ? `Ketuk untuk atur jumlah pesanan ${product.name} (${product.sku})`
                      : `${product.name} sedang habis`
                  }
                  className={`group text-left bg-[#FFFBF5] border rounded-2xl overflow-hidden shadow-xs transition-all duration-150 flex flex-col cursor-pointer ${
                    orderable
                      ? 'border-[#E5D1B8] hover:border-[#6F4E37] hover:shadow-md active:scale-[0.97]'
                      : 'border-[#E53935]/35 opacity-65'
                  } ${isPulsing ? 'ring-2 ring-[#4CAF50] scale-[0.98]' : ''}`}
                >
                  <div className="relative aspect-[4/3] w-full bg-[#EFE0CE] overflow-hidden">
                    {showPhoto ? (
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({
                            ...prev,
                            [product.id]: true,
                          }))
                        }
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                      />
                    ) : (
                      <ProductIllustration
                        illustrationKey={product.illustrationKey}
                        category={product.category}
                        name={product.name}
                      />
                    )}

                    {!orderable && (
                      <div className="absolute inset-0 bg-[#3E2723]/55 flex items-center justify-center">
                        <span className="px-3 py-1 rounded-lg bg-[#E53935] text-white font-display font-extrabold text-xs tracking-wider">
                          HABIS
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-1.5 sm:gap-2">
                    <div>
                      <div className="text-[11px] font-bold text-[#8D6E63] flex items-center gap-1.5 flex-wrap">
                        <span>{product.category}</span>
                        {typeof product.stock === 'number' && orderable && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`font-mono-num ${
                                product.stock <= lowStockThreshold
                                  ? 'text-[#E53935]'
                                  : 'text-[#6D4C41]'
                              }`}
                            >
                              Stok {product.stock}
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="font-display font-bold text-sm sm:text-[15px] text-[#3E2723] leading-snug mt-0.5 line-clamp-2">
                        {product.name}
                      </h3>
                      <div className="text-[10px] font-mono-num text-[#8D6E63] mt-0.5">
                        SKU {product.sku}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#F5E6D3]">
                      <span className="font-display font-bold text-sm sm:text-[15px] text-[#6F4E37] font-mono-num">
                        {formatRupiah(product.price)}
                      </span>
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                          orderable
                            ? 'bg-[#F5E6D3] group-hover:bg-[#6F4E37] text-[#6F4E37] group-hover:text-white'
                            : 'bg-[#FFEBEE] text-[#C62828]'
                        }`}
                      >
                        <Plus className="w-4 h-4" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <VariantModal
        key={activeProductForOrder?.id ?? 'closed'}
        product={activeProductForOrder}
        remainingStock={activeRemainingStock}
        onClose={() => setActiveProductForOrder(null)}
        onConfirm={(options) => {
          if (activeProductForOrder) {
            addToCart(activeProductForOrder, options);
            triggerCardPulse(activeProductForOrder.id);
          }
          setActiveProductForOrder(null);
        }}
      />
    </section>
  );
};
