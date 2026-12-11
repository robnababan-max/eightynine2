import React, { useEffect, useState } from 'react';
import { Check, ImagePlus, Sparkles, Trash2, X } from 'lucide-react';
import { usePosStore } from '../../store/usePosStore';
import { DrinkTemp, Product, ProductCategory } from '../../types/pos';
import { formatRupiah } from '../../utils/posLogic';
import { ProductIllustration } from '../ProductIllustration';

interface ProductFormModalProps {
  isOpen: boolean;
  editingProduct?: Product | null;
  onClose: () => void;
}

const CATEGORIES: Array<Exclude<ProductCategory, ProductCategory.ALL>> = [
  ProductCategory.COFFEE,
  ProductCategory.NON_COFFEE,
  ProductCategory.SNACK,
  ProductCategory.DESSERT,
];

const ILLUSTRATION_OPTIONS: Array<{
  key: string;
  label: string;
  category: Exclude<ProductCategory, ProductCategory.ALL>;
}> = [
  { key: 'kopi_susu', label: 'Es Kopi', category: ProductCategory.COFFEE },
  { key: 'cappuccino', label: 'Cappuccino', category: ProductCategory.COFFEE },
  { key: 'espresso', label: 'Espresso', category: ProductCategory.COFFEE },
  { key: 'v60', label: 'Manual Brew', category: ProductCategory.COFFEE },
  { key: 'matcha', label: 'Matcha', category: ProductCategory.NON_COFFEE },
  { key: 'thai_tea', label: 'Thai Tea', category: ProductCategory.NON_COFFEE },
  { key: 'chocolate', label: 'Cokelat', category: ProductCategory.NON_COFFEE },
  { key: 'lemon_tea', label: 'Lemon Tea', category: ProductCategory.NON_COFFEE },
  { key: 'croissant', label: 'Croissant', category: ProductCategory.SNACK },
  { key: 'donut', label: 'Donat', category: ProductCategory.SNACK },
  { key: 'fries', label: 'Kentang', category: ProductCategory.SNACK },
  { key: 'cheesecake', label: 'Kue/Dessert', category: ProductCategory.DESSERT },
];

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung'));
      img.onload = () => {
        const maxSize = 480;
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width >= height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Modal Tambah / Edit Produk & Inventaris FIFO Kasir UMKM Pro.
 */
export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  isOpen,
  editingProduct,
  onClose,
}) => {
  const addProduct = usePosStore((s) => s.addProduct);
  const updateProduct = usePosStore((s) => s.updateProduct);
  const pushToast = usePosStore((s) => s.pushToast);

  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState<
    Exclude<ProductCategory, ProductCategory.ALL>
  >(ProductCategory.COFFEE);
  const [buyPriceInput, setBuyPriceInput] = useState('12000');
  const [priceInput, setPriceInput] = useState('25000');
  const [description, setDescription] = useState('');
  const [hasVariants, setHasVariants] = useState(true);
  const [allowHot, setAllowHot] = useState(true);
  const [allowIce, setAllowIce] = useState(true);
  const [isAvailable, setIsAvailable] = useState(true);
  const [trackStock, setTrackStock] = useState(true);
  const [stockInput, setStockInput] = useState('20');
  const [minStockAlertInput, setMinStockAlertInput] = useState('5');
  const [isPopular, setIsPopular] = useState(false);
  const [illustrationKey, setIllustrationKey] = useState('kopi_susu');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!isOpen) return;
    if (editingProduct) {
      setName(editingProduct.name);
      setSku(editingProduct.sku || '');
      setCategory(editingProduct.category);
      setBuyPriceInput(String(editingProduct.buyPrice ?? 0));
      setPriceInput(String(editingProduct.price));
      setDescription(editingProduct.description || '');
      setHasVariants(editingProduct.hasVariants);
      const temps = editingProduct.availableTemps ?? [
        DrinkTemp.ICE,
        DrinkTemp.HOT,
      ];
      setAllowHot(temps.includes(DrinkTemp.HOT));
      setAllowIce(temps.includes(DrinkTemp.ICE));
      setIsAvailable(editingProduct.isAvailable !== false);
      setTrackStock(typeof editingProduct.stock === 'number');
      setStockInput(
        typeof editingProduct.stock === 'number'
          ? String(editingProduct.stock)
          : '20'
      );
      setMinStockAlertInput(String(editingProduct.minStockAlert ?? 5));
      setIsPopular(Boolean(editingProduct.isPopular));
      setIllustrationKey(editingProduct.illustrationKey || 'kopi_susu');
      setImageUrl(editingProduct.imageUrl);
    } else {
      setName('');
      setSku(`SKU-${Date.now().toString().slice(-5)}`);
      setCategory(ProductCategory.COFFEE);
      setBuyPriceInput('12000');
      setPriceInput('25000');
      setDescription('');
      setHasVariants(true);
      setAllowHot(true);
      setAllowIce(true);
      setIsAvailable(true);
      setTrackStock(true);
      setStockInput('20');
      setMinStockAlertInput('5');
      setIsPopular(false);
      setIllustrationKey('kopi_susu');
      setImageUrl(undefined);
    }
  }, [isOpen, editingProduct]);

  if (!isOpen) return null;

  const numericBuyPrice = Number(buyPriceInput.replace(/\D/g, '')) || 0;
  const numericPrice = Number(priceInput.replace(/\D/g, '')) || 0;
  const numericStock = Number(stockInput.replace(/\D/g, '')) || 0;
  const numericMinAlert = Number(minStockAlertInput.replace(/\D/g, '')) || 5;
  const estMargin = numericPrice - numericBuyPrice;

  const handleCategoryChange = (
    nextCat: Exclude<ProductCategory, ProductCategory.ALL>
  ) => {
    setCategory(nextCat);
    if (!editingProduct) {
      const isDrink =
        nextCat === ProductCategory.COFFEE ||
        nextCat === ProductCategory.NON_COFFEE;
      setHasVariants(isDrink);
      const defaultKey =
        nextCat === ProductCategory.COFFEE
          ? 'kopi_susu'
          : nextCat === ProductCategory.NON_COFFEE
            ? 'matcha'
            : nextCat === ProductCategory.SNACK
              ? 'croissant'
              : 'cheesecake';
      setIllustrationKey(defaultKey);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageUrl(compressed);
    } catch {
      pushToast('error', 'Foto tidak bisa dimuat. Coba gambar JPG/PNG lain.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanSku = sku.trim().toUpperCase();
    if (!cleanName) {
      pushToast('error', 'Nama produk wajib diisi terlebih dahulu.');
      return;
    }
    if (!cleanSku) {
      pushToast('error', 'Kode SKU / Barcode wajib diisi.');
      return;
    }
    if (numericPrice <= 0) {
      pushToast('error', 'Harga jual harus lebih dari Rp 0.');
      return;
    }

    const temps: DrinkTemp[] = [];
    if (allowIce) temps.push(DrinkTemp.ICE);
    if (allowHot) temps.push(DrinkTemp.HOT);
    if (hasVariants && temps.length === 0) {
      temps.push(DrinkTemp.ICE);
    }

    const payload: Omit<Product, 'id'> = {
      sku: cleanSku,
      name: cleanName,
      category,
      buyPrice: numericBuyPrice,
      price: numericPrice,
      description:
        description.trim() || `Produk unggulan ${cleanName} siap saji.`,
      hasVariants,
      availableTemps: hasVariants ? temps : undefined,
      imageUrl,
      illustrationKey,
      isPopular,
      isAvailable,
      stock: trackStock ? numericStock : undefined,
      minStockAlert: trackStock ? numericMinAlert : undefined,
    };

    if (editingProduct) {
      updateProduct(editingProduct.id, payload);
    } else {
      addProduct(payload);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#3E2723]/65 flex items-center justify-center p-2.5 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-form-title"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl animate-pop-in"
      >
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#F5E6D3]/80 border-b border-[#E5D1B8] flex items-center justify-between gap-3">
          <div>
            <h2
              id="product-form-title"
              className="font-display font-bold text-lg text-[#3E2723]"
            >
              {editingProduct ? `Edit Produk: ${editingProduct.name}` : 'Tambah Produk Baru'}
            </h2>
            <p className="text-xs text-[#6D4C41]">
              Produk langsung tersinkronisasi ke semua perangkat kasir.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form produk"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-[#E5D1B8] text-[#6F4E37] hover:bg-[#F5E6D3] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto warm-scroll p-4 sm:p-6 space-y-4">
          {/* Nama & SKU */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-7">
              <label
                htmlFor="menu-name-input"
                className="block text-xs font-bold text-[#3E2723] mb-1.5"
              >
                Nama Produk *
              </label>
              <input
                id="menu-name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Es Kopi Pandan / Beras 5kg"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-white border border-[#D7C0A5] text-sm font-bold text-[#3E2723] focus:outline-none focus:ring-2 focus:ring-[#6F4E37]"
              />
            </div>

            <div className="sm:col-span-5">
              <label
                htmlFor="menu-sku-input"
                className="block text-xs font-bold text-[#3E2723] mb-1.5"
              >
                SKU / Barcode *
              </label>
              <input
                id="menu-sku-input"
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Contoh: COF-009 / 89912345"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-white border border-[#D7C0A5] text-sm font-mono-num font-bold text-[#3E2723] focus:outline-none focus:ring-2 focus:ring-[#6F4E37]"
              />
            </div>
          </div>

          {/* Harga Beli (Modal) & Harga Jual */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-6">
              <label
                htmlFor="menu-buy-price-input"
                className="block text-xs font-bold text-[#3E2723] mb-1.5"
              >
                Harga Beli / Modal Awal (HPP FIFO)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[#6F4E37]">
                  Rp
                </span>
                <input
                  id="menu-buy-price-input"
                  type="text"
                  inputMode="numeric"
                  value={numericBuyPrice.toLocaleString('id-ID')}
                  onChange={(e) =>
                    setBuyPriceInput(e.target.value.replace(/\D/g, ''))
                  }
                  className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl bg-white border border-[#D7C0A5] font-display font-bold text-base font-mono-num text-[#3E2723] focus:outline-none focus:ring-2 focus:ring-[#6F4E37]"
                />
              </div>
            </div>

            <div className="sm:col-span-6">
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="menu-price-input"
                  className="text-xs font-bold text-[#3E2723]"
                >
                  Harga Jual *
                </label>
                <span
                  className={`text-[11px] font-bold font-mono-num ${
                    estMargin >= 0 ? 'text-[#2E7D32]' : 'text-[#E53935]'
                  }`}
                >
                  Margin: {formatRupiah(estMargin)}
                </span>
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[#6F4E37]">
                  Rp
                </span>
                <input
                  id="menu-price-input"
                  type="text"
                  inputMode="numeric"
                  value={numericPrice.toLocaleString('id-ID')}
                  onChange={(e) =>
                    setPriceInput(e.target.value.replace(/\D/g, ''))
                  }
                  className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl bg-white border border-[#D7C0A5] font-display font-bold text-base font-mono-num text-[#3E2723] focus:outline-none focus:ring-2 focus:ring-[#6F4E37]"
                />
              </div>
            </div>
          </div>

          {/* Kategori */}
          <div>
            <span className="block text-xs font-bold text-[#3E2723] mb-1.5">
              Kategori Produk
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategoryChange(cat)}
                    className={`min-h-[44px] px-3 rounded-xl border-2 text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-[#6F4E37] border-[#6F4E37] text-white'
                        : 'bg-white border-[#E5D1B8] text-[#5D4037] hover:bg-[#FBF1E4]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ketersediaan & Pelacakan Stok FIFO */}
          <div className="p-3.5 rounded-2xl bg-[#FBF1E4]/75 border border-[#E5D1B8] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#3E2723]">
                  Status Ketersediaan
                </div>
                <div className="text-[11px] text-[#6D4C41]">
                  Matikan jika produk sedang kosong sementara
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsAvailable(true)}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    isAvailable
                      ? 'bg-[#4CAF50] border-[#4CAF50] text-white'
                      : 'bg-white border-[#D7C0A5] text-[#6D4C41]'
                  }`}
                >
                  Tersedia
                </button>
                <button
                  type="button"
                  onClick={() => setIsAvailable(false)}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    !isAvailable
                      ? 'bg-[#E53935] border-[#E53935] text-white'
                      : 'bg-white border-[#D7C0A5] text-[#6D4C41]'
                  }`}
                >
                  Habis
                </button>
              </div>
            </div>

            <div className="pt-2.5 border-t border-[#E5D1B8] space-y-2.5">
              <label className="flex items-center gap-2 text-xs font-bold text-[#3E2723] cursor-pointer">
                <input
                  type="checkbox"
                  checked={trackStock}
                  onChange={(e) => setTrackStock(e.target.checked)}
                  className="w-4 h-4 accent-[#6F4E37]"
                />
                <span>Lacak stok otomatis (berkurang saat transaksi & hitung HPP FIFO)</span>
              </label>

              {trackStock && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label
                      htmlFor="menu-stock-input"
                      className="block text-[11px] font-bold text-[#6D4C41] mb-1"
                    >
                      Jumlah Stok Saat Ini
                    </label>
                    <input
                      id="menu-stock-input"
                      type="number"
                      min={0}
                      value={stockInput}
                      onChange={(e) => setStockInput(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-[#D7C0A5] text-sm font-bold font-mono-num text-[#3E2723]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="menu-min-alert-input"
                      className="block text-[11px] font-bold text-[#6D4C41] mb-1"
                    >
                      Peringatan Stok Menipis (&le;)
                    </label>
                    <input
                      id="menu-min-alert-input"
                      type="number"
                      min={0}
                      value={minStockAlertInput}
                      onChange={(e) => setMinStockAlertInput(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-[#D7C0A5] text-sm font-bold font-mono-num text-[#3E2723]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Opsi Varian Minuman & Menu Favorit */}
          <div className="p-3.5 rounded-2xl bg-[#FBF1E4]/75 border border-[#E5D1B8] space-y-2.5">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-bold text-[#3E2723]">
                  Tampilkan Pilihan Size (Regular/Large) & Suhu
                </div>
                <div className="text-[11px] text-[#6D4C41]">
                  Aktifkan untuk produk minuman F&B agar kasir bisa memilih varian saat order
                </div>
              </div>
              <input
                type="checkbox"
                checked={hasVariants}
                onChange={(e) => setHasVariants(e.target.checked)}
                className="w-5 h-5 accent-[#6F4E37]"
              />
            </label>

            {hasVariants && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="text-xs font-bold text-[#6D4C41]">
                  Pilihan Suhu:
                </span>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3E2723] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowIce}
                    onChange={(e) => setAllowIce(e.target.checked)}
                    className="w-4 h-4 accent-[#6F4E37]"
                  />
                  <span>Ice (Dingin)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3E2723] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowHot}
                    onChange={(e) => setAllowHot(e.target.checked)}
                    className="w-4 h-4 accent-[#6F4E37]"
                  />
                  <span>Hot (Panas)</span>
                </label>
              </div>
            )}

            <label className="flex items-center gap-2 pt-2 border-t border-[#E5D1B8] text-xs font-bold text-[#3E2723] cursor-pointer">
              <input
                type="checkbox"
                checked={isPopular}
                onChange={(e) => setIsPopular(e.target.checked)}
                className="w-4 h-4 accent-[#6F4E37]"
              />
              <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
              <span>Tandai sebagai Produk Unggulan / Terlaris</span>
            </label>
          </div>

          {/* Upload Foto atau Pilih Ikon */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#3E2723]">
                Gambar Produk (Upload Foto atau Pilih Ilustrasi)
              </span>
              <div className="flex items-center gap-2">
                <label className="min-h-[38px] px-3 rounded-xl bg-[#F5E6D3] hover:bg-[#E8D2B5] text-[#3E2723] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-4 h-4" />
                  <span>Upload Foto</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => setImageUrl(undefined)}
                    className="min-h-[38px] px-2.5 rounded-xl bg-[#FFEBEE] text-[#C62828] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Pakai Ikon</span>
                  </button>
                )}
              </div>
            </div>

            {imageUrl ? (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-white border border-[#E5D1B8]">
                <img
                  src={imageUrl}
                  alt="Preview produk"
                  className="w-20 h-16 rounded-lg object-cover border border-[#E5D1B8]"
                />
                <div className="text-xs text-[#6D4C41]">
                  Foto produk terpasang dan siap ditampilkan di layar kasir.
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {ILLUSTRATION_OPTIONS.map((opt) => {
                  const selected = illustrationKey === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setIllustrationKey(opt.key)}
                      className={`p-1.5 rounded-xl border-2 flex flex-col items-center gap-1 transition-all cursor-pointer ${
                        selected
                          ? 'border-[#6F4E37] bg-[#F5E6D3]/60 shadow-xs'
                          : 'border-[#E5D1B8] bg-white hover:border-[#C2A485]'
                      }`}
                    >
                      <div className="w-full aspect-[4/3] rounded-lg overflow-hidden">
                        <ProductIllustration
                          illustrationKey={opt.key}
                          category={opt.category}
                          name={opt.label}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-[#3E2723] truncate w-full text-center">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Deskripsi */}
          <div>
            <label
              htmlFor="menu-desc-input"
              className="block text-xs font-bold text-[#3E2723] mb-1.5"
            >
              Deskripsi Singkat (Opsional)
            </label>
            <input
              id="menu-desc-input"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Kemasan 500g / Espresso dengan susu segar"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D7C0A5] text-sm text-[#3E2723]"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#F5E6D3]/70 border-t border-[#E5D1B8] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-4 rounded-xl border border-[#D7C0A5] bg-white hover:bg-[#F5E6D3] text-[#3E2723] font-bold text-sm cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="min-h-[46px] px-6 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-display font-bold text-sm inline-flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{editingProduct ? 'Simpan Perubahan' : 'Simpan Produk'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
