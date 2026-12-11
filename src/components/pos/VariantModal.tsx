import React, { useState } from 'react';
import {
  Check,
  Coffee,
  Flame,
  Minus,
  Plus,
  Snowflake,
  X,
} from 'lucide-react';
import { DrinkSize, DrinkTemp, Product } from '../../types/pos';
import {
  EXTRA_SHOT_SURCHARGE,
  LARGE_SIZE_SURCHARGE,
  calculateCartItemPrice,
  formatRupiah,
} from '../../utils/posLogic';

interface VariantModalProps {
  product: Product | null;
  remainingStock?: number;
  onClose: () => void;
  onConfirm: (options: {
    size?: DrinkSize;
    temp?: DrinkTemp;
    notes: string;
    extraShot: boolean;
    quantity: number;
  }) => void;
}

const QUICK_NOTE_OPTIONS = [
  'Less Sugar',
  'Normal Sugar',
  'Less Ice',
  'No Ice',
  'Pisah Gula',
];

const QUICK_QTY_PRESETS = [1, 2, 3, 5, 10];

/**
 * Popup tambah pesanan menu: atur jumlah pesanan (qty), varian (jika ada), dan catatan item.
 */
export const VariantModal: React.FC<VariantModalProps> = ({
  product,
  remainingStock,
  onClose,
  onConfirm,
}) => {
  const [quantity, setQuantity] = useState<number>(1);
  const [size, setSize] = useState<DrinkSize>(DrinkSize.REGULAR);
  const [temp, setTemp] = useState<DrinkTemp>(
    product?.availableTemps?.[0] ?? DrinkTemp.ICE
  );
  const [extraShot, setExtraShot] = useState(false);
  const [notes, setNotes] = useState('');

  if (!product) return null;

  const hasVariants = Boolean(product.hasVariants);
  const availableTemps = product.availableTemps ?? [DrinkTemp.ICE, DrinkTemp.HOT];
  const unitPrice = hasVariants
    ? calculateCartItemPrice(product.price, size, extraShot)
    : product.price;
  const maxAllowed =
    typeof remainingStock === 'number' ? Math.max(0, remainingStock) : undefined;
  const safeQuantity =
    typeof maxAllowed === 'number'
      ? Math.max(1, Math.min(quantity, Math.max(1, maxAllowed)))
      : Math.max(1, quantity);
  const totalItemPrice = unitPrice * safeQuantity;

  const setClampedQty = (next: number) => {
    const clean = Number.isFinite(next) ? Math.floor(next) : 1;
    const minBounded = Math.max(1, clean);
    if (typeof maxAllowed === 'number' && maxAllowed > 0) {
      setQuantity(Math.min(minBounded, maxAllowed));
    } else {
      setQuantity(minBounded);
    }
  };

  const toggleQuickNote = (chip: string) => {
    const parts = notes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.includes(chip)) {
      setNotes(parts.filter((p) => p !== chip).join(', '));
    } else {
      setNotes([...parts, chip].join(', '));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (typeof maxAllowed === 'number' && maxAllowed <= 0) return;

    onConfirm({
      size: hasVariants ? size : undefined,
      temp: hasVariants
        ? availableTemps.includes(temp)
          ? temp
          : availableTemps[0]
        : undefined,
      notes: notes.trim(),
      extraShot: hasVariants ? extraShot : false,
      quantity: safeQuantity,
    });
  };

  const outOfRemainingStock =
    typeof maxAllowed === 'number' && maxAllowed <= 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#3E2723]/65 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="variant-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-pop-in"
      >
        {/* Header Modal */}
        <div className="shrink-0 px-5 sm:px-6 py-3.5 sm:py-4 bg-[#F5E6D3]/70 border-b border-[#E5D1B8] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#6F4E37]">
              {product.category} · {formatRupiah(product.price)} / item
            </p>
            <h3
              id="variant-modal-title"
              className="font-display text-lg sm:text-xl font-bold text-[#3E2723] truncate"
            >
              {product.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pilihan menu"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#FFFBF5] border border-[#E5D1B8] text-[#6F4E37] hover:bg-[#F5E6D3] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto warm-scroll p-5 sm:p-6 space-y-4 sm:space-y-5">
          {/* Atur Jumlah Pesanan (Selalu Tampil untuk Semua Produk) */}
          <div className="p-4 rounded-2xl bg-white border-2 border-[#E5D1B8] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="order-qty-input"
                className="text-sm font-bold text-[#3E2723]"
              >
                Jumlah yang Dipesan
              </label>
              {typeof remainingStock === 'number' && (
                <span
                  className={`text-xs font-mono-num font-bold ${
                    outOfRemainingStock ? 'text-[#E53935]' : 'text-[#2E7D32]'
                  }`}
                >
                  {outOfRemainingStock
                    ? 'Semua stok sudah di keranjang'
                    : `Sisa stok: ${remainingStock} unit`}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="Kurangi jumlah pesanan"
                disabled={safeQuantity <= 1 || outOfRemainingStock}
                onClick={() => setClampedQty(safeQuantity - 1)}
                className="min-h-[50px] min-w-[54px] rounded-xl bg-[#F5E6D3] hover:bg-[#E8D2B5] disabled:opacity-45 text-[#3E2723] flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-5 h-5" />
              </button>

              <input
                id="order-qty-input"
                type="number"
                inputMode="numeric"
                min={1}
                max={maxAllowed}
                disabled={outOfRemainingStock}
                value={safeQuantity}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isNaN(val)) {
                    setClampedQty(val);
                  }
                }}
                aria-label="Jumlah pesanan"
                className="flex-1 min-w-0 min-h-[50px] px-3 rounded-xl bg-[#FFFBF5] border-2 border-[#D7C0A5] text-center font-display font-extrabold text-xl font-mono-num text-[#3E2723] focus:outline-none focus:ring-2 focus:ring-[#6F4E37]"
              />

              <button
                type="button"
                aria-label="Tambah jumlah pesanan"
                disabled={
                  outOfRemainingStock ||
                  (typeof maxAllowed === 'number' && safeQuantity >= maxAllowed)
                }
                onClick={() => setClampedQty(safeQuantity + 1)}
                className="min-h-[50px] min-w-[54px] rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] disabled:opacity-45 text-white flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>

            {/* Pilihan Cepat Jumlah */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-[#6D4C41] mr-1">
                Cepat:
              </span>
              {QUICK_QTY_PRESETS.map((preset) => {
                const disabledPreset =
                  outOfRemainingStock ||
                  (typeof maxAllowed === 'number' && preset > maxAllowed);
                const isSelected = safeQuantity === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={disabledPreset}
                    onClick={() => setClampedQty(preset)}
                    className={`min-h-[36px] min-w-[42px] px-2.5 rounded-lg text-xs font-mono-num font-bold border transition-colors cursor-pointer disabled:opacity-35 ${
                      isSelected
                        ? 'bg-[#6F4E37] border-[#6F4E37] text-white'
                        : 'bg-[#F5E6D3]/65 border-[#E5D1B8] text-[#3E2723] hover:bg-[#F5E6D3]'
                    }`}
                  >
                    {preset}x
                  </button>
                );
              })}
            </div>
          </div>

          {hasVariants && (
            <>
              {/* Pilihan Ukuran */}
              <div>
                <label className="block text-sm font-bold text-[#3E2723] mb-2">
                  Pilih Ukuran Gelas
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    {
                      val: DrinkSize.REGULAR,
                      label: 'Regular',
                      sub: 'Harga standar',
                    },
                    {
                      val: DrinkSize.LARGE,
                      label: 'Large',
                      sub: `+${formatRupiah(LARGE_SIZE_SURCHARGE)}`,
                    },
                  ].map((opt) => {
                    const active = size === opt.val;
                    return (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => setSize(opt.val)}
                        className={`min-h-[54px] px-4 py-2.5 rounded-xl border-2 text-left flex items-center justify-between transition-all cursor-pointer ${
                          active
                            ? 'bg-[#6F4E37] border-[#6F4E37] text-white shadow-sm'
                            : 'bg-[#FFFBF5] border-[#E5D1B8] text-[#3E2723] hover:border-[#6F4E37]'
                        }`}
                      >
                        <div>
                          <div className="font-bold text-sm">{opt.label}</div>
                          <div
                            className={`text-xs ${
                              active ? 'text-[#F5E6D3]' : 'text-[#6D4C41]'
                            }`}
                          >
                            {opt.sub}
                          </div>
                        </div>
                        {active && <Check className="w-5 h-5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pilihan Suhu */}
              <div>
                <label className="block text-sm font-bold text-[#3E2723] mb-2">
                  Pilih Penyajian (Suhu)
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {availableTemps.map((t) => {
                    const active = temp === t;
                    const isHot = t === DrinkTemp.HOT;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTemp(t)}
                        className={`min-h-[52px] px-4 py-2 rounded-xl border-2 flex items-center justify-center gap-2 font-bold text-sm transition-all cursor-pointer ${
                          active
                            ? 'bg-[#6F4E37] border-[#6F4E37] text-white shadow-sm'
                            : 'bg-[#FFFBF5] border-[#E5D1B8] text-[#3E2723] hover:border-[#6F4E37]'
                        }`}
                      >
                        {isHot ? (
                          <Flame className="w-4 h-4" />
                        ) : (
                          <Snowflake className="w-4 h-4" />
                        )}
                        <span>{isHot ? 'Panas (Hot)' : 'Dingin (Ice)'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tambahan Extra Shot (Khusus Coffee) */}
              {product.category === 'Coffee' && (
                <div>
                  <button
                    type="button"
                    onClick={() => setExtraShot((v) => !v)}
                    className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl border-2 flex items-center justify-between text-sm font-bold transition-all cursor-pointer ${
                      extraShot
                        ? 'bg-[#A3B18A]/25 border-[#6E8254] text-[#2F3E22]'
                        : 'bg-[#FFFBF5] border-[#E5D1B8] text-[#3E2723] hover:border-[#6F4E37]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Coffee className="w-4 h-4" />
                      Tambah Extra Shot Espresso
                    </span>
                    <span className="font-mono-num">
                      +{formatRupiah(EXTRA_SHOT_SURCHARGE)}
                    </span>
                  </button>
                </div>
              )}
            </>
          )}

          {/* Catatan Pelanggan */}
          <div>
            <label
              htmlFor="variant-notes-input"
              className="block text-sm font-bold text-[#3E2723] mb-2"
            >
              Catatan Khusus (Opsional)
            </label>
            {hasVariants && (
              <div className="flex flex-wrap gap-2 mb-2.5">
                {QUICK_NOTE_OPTIONS.map((chip) => {
                  const selected = notes
                    .split(',')
                    .map((s) => s.trim())
                    .includes(chip);
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => toggleQuickNote(chip)}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#6F4E37] border-[#6F4E37] text-white'
                          : 'bg-[#F5E6D3]/60 border-[#E5D1B8] text-[#5D4037] hover:bg-[#F5E6D3]'
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
            )}
            <input
              id="variant-notes-input"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                hasVariants
                  ? 'Contoh: "less sugar, susu oat..."'
                  : 'Contoh: "dibungkus terpisah / pedas sedang..."'
              }
              className="w-full min-h-[46px] px-4 rounded-xl bg-white border border-[#D7C0A5] text-sm text-[#3E2723] placeholder:text-[#9A7B6A] focus:outline-none focus:ring-2 focus:ring-[#6F4E37]"
            />
          </div>
        </div>

        {/* Footer CTA */}
        <div className="px-5 sm:px-6 py-4 bg-[#F5E6D3]/50 border-t border-[#E5D1B8] flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold text-[#6D4C41]">
              Subtotal ({safeQuantity} item)
            </div>
            <div className="font-display font-bold text-xl text-[#3E2723] font-mono-num">
              {formatRupiah(totalItemPrice)}
            </div>
          </div>

          <button
            type="submit"
            disabled={outOfRemainingStock}
            className="min-h-[52px] px-5 sm:px-6 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] disabled:bg-[#BDBDBD] text-white font-display font-bold text-sm sm:text-base flex items-center gap-2 shadow-sm transition-transform active:scale-[0.98] cursor-pointer"
          >
            <Plus className="w-5 h-5 shrink-0" />
            <span>Tambah {safeQuantity} ke Keranjang</span>
          </button>
        </div>
      </form>
    </div>
  );
};
