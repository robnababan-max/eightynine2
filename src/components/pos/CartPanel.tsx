import React, { useState } from 'react';
import {
  CreditCard,
  Gift,
  MessageSquare,
  Minus,
  PauseCircle,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  UserPlus,
  Utensils,
  X,
  XCircle,
} from 'lucide-react';
import { usePosStore } from '../../store/usePosStore';
import { CartItem, DiscountType, OrderType } from '../../types/pos';
import {
  calculateCartSummary,
  formatRupiah,
  isPromoActiveAt,
} from '../../utils/posLogic';
import { ConfirmDialog } from './ConfirmDialog';

interface CartPanelProps {
  onOpenPayment: () => void;
  onCloseDrawer?: () => void;
}

const QUICK_TABLES = ['Meja 01', 'Meja 02', 'Meja 03', 'Meja 04', 'Meja 05', 'Meja 06'];

/**
 * Panel Keranjang Kanan (35% Lebar Layar pada Tablet Landscape, atau Drawer pada HP)
 * Mendukung pemilihan Member/Pelanggan, Voucher Poin, Promo BOGO/PWP/Jadwal, Hold, Void, dan Bayar.
 */
export const CartPanel: React.FC<CartPanelProps> = ({
  onOpenPayment,
  onCloseDrawer,
}) => {
  const isTrainingMode = usePosStore((s) => s.isTrainingMode);
  const cart = usePosStore((s) =>
    s.isTrainingMode ? s.trainingDraftCart : s.draftCart
  );
  const customers = usePosStore((s) =>
    s.isTrainingMode ? s.trainingCustomers : s.customers
  );
  const promos = usePosStore((s) =>
    s.isTrainingMode ? s.trainingPromos : s.promos
  );
  const storeSettings = usePosStore((s) => s.storeSettings);
  const setOrderType = usePosStore((s) => s.setOrderType);
  const setCustomerLabel = usePosStore((s) => s.setCustomerLabel);
  const setCartCustomer = usePosStore((s) => s.setCartCustomer);
  const setCartDiscount = usePosStore((s) => s.setCartDiscount);
  const applyCartPromo = usePosStore((s) => s.applyCartPromo);
  const updateItemQuantity = usePosStore((s) => s.updateItemQuantity);
  const updateItemNotes = usePosStore((s) => s.updateItemNotes);
  const removeCartItem = usePosStore((s) => s.removeCartItem);
  const holdCurrentOrder = usePosStore((s) => s.holdCurrentOrder);
  const voidCurrentCart = usePosStore((s) => s.voidCurrentCart);
  const pushToast = usePosStore((s) => s.pushToast);

  const [itemToDelete, setItemToDelete] = useState<CartItem | null>(null);
  const [showVoidConfirm, setShowVoidConfirm] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [showDiscountBox, setShowDiscountBox] = useState(false);
  const [customDiscType, setCustomDiscType] = useState<DiscountType>('PERCENT');
  const [customDiscVal, setCustomDiscVal] = useState('');

  const {
    subtotal,
    discountAmount,
    serviceChargeAmount,
    taxAmount,
    total,
    itemCount,
  } = calculateCartSummary(cart.items, cart.discount, storeSettings);

  const activeCustomer = customers.find((c) => c.id === cart.customerId);
  const activeVouchers = (activeCustomer?.vouchers ?? []).filter(
    (v) => !v.isUsed && subtotal >= v.minSpend
  );
  const activePromos = promos.filter((p) => isPromoActiveAt(p));

  const handlePayClick = () => {
    if (cart.items.length === 0) {
      pushToast('error', 'Keranjang masih kosong. Pilih produk dulu ya.');
      return;
    }
    onOpenPayment();
  };

  const handleHoldClick = () => {
    const held = holdCurrentOrder();
    if (held && onCloseDrawer) {
      onCloseDrawer();
    }
  };

  const handleVoidClick = () => {
    if (cart.items.length === 0) {
      pushToast('error', 'Belum ada pesanan di keranjang untuk dibatalkan.');
      return;
    }
    setShowVoidConfirm(true);
  };

  return (
    <aside
      data-tour="cart-panel"
      aria-label="Keranjang Pesanan Aktif"
      className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl flex flex-col h-full min-h-0 shadow-sm overflow-hidden"
    >
      {/* Header Ringkas: Tipe Pesanan, Member & Meja */}
      <div
        data-tour="order-type"
        className="shrink-0 px-3.5 py-3 bg-[#F5E6D3]/60 border-b border-[#E5D1B8] space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-display font-bold text-base text-[#3E2723]">
              Keranjang
            </h2>
            <span className="text-xs font-bold text-[#6D4C41] font-mono-num">
              ({itemCount} item{isTrainingMode ? ' · Latihan' : ''})
            </span>
          </div>

          {onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              className="min-h-[38px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-xs font-bold text-[#6F4E37] cursor-pointer"
            >
              Tutup
            </button>
          )}
        </div>

        <div className="grid grid-cols-12 gap-2">
          <div className="col-span-6 grid grid-cols-2 gap-1 bg-white p-1 rounded-xl border border-[#D7C0A5]">
            <button
              type="button"
              onClick={() => setOrderType(OrderType.DINE_IN)}
              className={`min-h-[36px] px-1.5 rounded-lg flex items-center justify-center gap-1 text-xs font-bold transition-all cursor-pointer ${
                cart.orderType === OrderType.DINE_IN
                  ? 'bg-[#6F4E37] text-white shadow-xs'
                  : 'text-[#5D4037] hover:bg-[#FBF1E4]'
              }`}
            >
              <Utensils className="w-3.5 h-3.5 shrink-0" />
              <span>Dine In</span>
            </button>
            <button
              type="button"
              onClick={() => setOrderType(OrderType.TAKEAWAY)}
              className={`min-h-[36px] px-1.5 rounded-lg flex items-center justify-center gap-1 text-xs font-bold transition-all cursor-pointer ${
                cart.orderType === OrderType.TAKEAWAY
                  ? 'bg-[#6F4E37] text-white shadow-xs'
                  : 'text-[#5D4037] hover:bg-[#FBF1E4]'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
              <span>Takeaway</span>
            </button>
          </div>

          <div className="col-span-6">
            <input
              id="customer-label-input"
              aria-label={
                cart.orderType === OrderType.DINE_IN
                  ? 'Nomor Meja'
                  : 'Nama Pelanggan'
              }
              type="text"
              value={cart.customerLabel}
              onChange={(e) => setCustomerLabel(e.target.value)}
              placeholder={
                cart.orderType === OrderType.DINE_IN
                  ? 'Nomor Meja...'
                  : 'Nama Pelanggan...'
              }
              className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-xs sm:text-sm font-bold text-[#3E2723] focus:outline-none focus:ring-2 focus:ring-[#6F4E37]"
            />
          </div>
        </div>

        {/* Pilihan Member / Pelanggan Loyalitas */}
        <div className="flex items-center gap-1.5">
          <UserPlus className="w-3.5 h-3.5 text-[#6F4E37] shrink-0" />
          <select
            aria-label="Pilih Member Loyalitas"
            value={cart.customerId || ''}
            onChange={(e) => setCartCustomer(e.target.value || undefined)}
            className="flex-1 min-h-[36px] px-2.5 rounded-xl bg-white border border-[#D7C0A5] text-xs font-bold text-[#3E2723]"
          >
            <option value="">Tamu Umum (Tanpa Poin)</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.points} Poin ({c.phone})
              </option>
            ))}
          </select>
        </div>

        {cart.orderType === OrderType.DINE_IN && !cart.customerId && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#6D4C41] shrink-0">
              Meja:
            </span>
            <div className="grid grid-cols-6 gap-1 flex-1">
              {QUICK_TABLES.map((t, idx) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setCustomerLabel(t)}
                  aria-label={t}
                  className={`min-h-[32px] rounded-lg text-xs font-bold font-mono-num border transition-colors cursor-pointer ${
                    cart.customerLabel === t
                      ? 'bg-[#A3B18A] border-[#6E8254] text-[#1E2A16]'
                      : 'bg-white border-[#E5D1B8] text-[#6D4C41] hover:bg-[#F5E6D3]'
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Daftar Item Keranjang */}
      <div className="flex-1 overflow-y-auto warm-scroll p-3.5 space-y-2.5">
        {cart.items.length === 0 ? (
          <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center px-4">
            <div className="w-14 h-14 rounded-2xl bg-[#F5E6D3] text-[#6F4E37] flex items-center justify-center mb-3">
              <ShoppingBag className="w-7 h-7" />
            </div>
            <p className="font-display font-bold text-sm text-[#3E2723]">
              Keranjang masih kosong
            </p>
            <p className="text-xs text-[#6D4C41] mt-1 leading-relaxed">
              Ketuk produk di sebelah kiri atau scan barcode SKU untuk mulai transaksi.
            </p>
          </div>
        ) : (
          cart.items.map((item) => {
            const variantText = [
              item.size,
              item.temp,
              item.extraShot ? 'Extra Shot' : null,
            ]
              .filter(Boolean)
              .join(' · ');

            const isEditingNote = editingNoteId === item.cartItemId;

            return (
              <div
                key={item.cartItemId}
                className="p-3 rounded-xl bg-[#FBF1E4]/75 border border-[#E5D1B8] animate-pop-in space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h4 className="font-display font-bold text-sm text-[#3E2723] leading-snug">
                      {item.name}
                    </h4>
                    {variantText && (
                      <div className="text-xs font-semibold text-[#6F4E37] mt-0.5">
                        {variantText}
                      </div>
                    )}
                    {item.notes && !isEditingNote && (
                      <div className="text-xs text-[#6D4C41] mt-0.5 italic">
                        Catatan: {item.notes}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setItemToDelete(item)}
                    aria-label={`Hapus ${item.name}`}
                    className="min-h-[38px] min-w-[38px] rounded-lg text-[#E53935] hover:bg-[#FFEBEE] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {isEditingNote ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Tulis catatan..."
                      className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-white border border-[#D7C0A5] text-xs text-[#3E2723]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        updateItemNotes(item.cartItemId, noteDraft);
                        setEditingNoteId(null);
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-[#6F4E37] text-white text-xs font-bold cursor-pointer"
                    >
                      Simpan
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNoteId(item.cartItemId);
                      setNoteDraft(item.notes || '');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6F4E37] hover:underline cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{item.notes ? 'Ubah Catatan' : 'Tambah Catatan'}</span>
                  </button>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (item.quantity === 1) {
                          setItemToDelete(item);
                        } else {
                          updateItemQuantity(item.cartItemId, -1);
                        }
                      }}
                      aria-label={`Kurangi jumlah ${item.name}`}
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-[#D7C0A5] hover:bg-[#F5E6D3] text-[#3E2723] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-9 text-center font-display font-bold text-base text-[#3E2723] font-mono-num">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateItemQuantity(item.cartItemId, 1)}
                      aria-label={`Tambah jumlah ${item.name}`}
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-[#D7C0A5] hover:bg-[#F5E6D3] text-[#3E2723] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="text-right">
                    <div className="text-[11px] text-[#6D4C41] font-mono-num">
                      @{formatRupiah(item.unitPrice)}
                    </div>
                    <div className="font-display font-bold text-sm text-[#3E2723] font-mono-num">
                      {formatRupiah(item.unitPrice * item.quantity)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Sticky Footer: Promo / Voucher / Diskon, Ringkasan Total, Hold, Void, dan BAYAR */}
      <div className="shrink-0 p-3.5 sm:p-4 bg-[#F5E6D3]/70 border-t border-[#E5D1B8] space-y-2.5">
        {cart.items.length > 0 && (
          <div className="space-y-1.5">
            {cart.discount && cart.discount.value > 0 ? (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#E8F5E9] border border-[#4CAF50]/40 text-xs font-bold text-[#1B5E20]">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Tag className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {cart.discount.label ||
                      (cart.discount.type === 'PERCENT'
                        ? `Diskon ${cart.discount.value}%`
                        : `Potongan ${formatRupiah(cart.discount.value)}`)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setCartDiscount(null)}
                  aria-label="Hapus diskon"
                  className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : showDiscountBox ? (
              <div className="p-2.5 rounded-xl bg-white border border-[#D7C0A5] space-y-2 max-h-56 overflow-y-auto warm-scroll">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#3E2723]">
                    Promo Aktif, Voucher & Diskon
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDiscountBox(false)}
                    className="text-[11px] font-bold text-[#6D4C41] hover:underline cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>

                {/* Voucher Member */}
                {activeVouchers.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] font-bold text-[#2E7D32]">
                      Voucher Member Tersedia:
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {activeVouchers.map((v) => (
                        <button
                          key={v.code}
                          type="button"
                          onClick={() => {
                            setCartDiscount(
                              {
                                type: 'NOMINAL',
                                value: v.discountAmount,
                                label: `Voucher ${v.code}`,
                              },
                              v.code
                            );
                            setShowDiscountBox(false);
                          }}
                          className="min-h-[30px] px-2.5 rounded-lg bg-[#E8F5E9] border border-[#4CAF50]/40 text-[11px] font-bold text-[#1B5E20] cursor-pointer"
                        >
                          {v.code} (-{formatRupiah(v.discountAmount)})
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Promo Toko Aktif (BOGO / PWP / Persen / Nominal) */}
                {activePromos.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] font-bold text-[#6F4E37]">
                      Promo Berjalan:
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {activePromos.map((pr) => (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() => {
                            if (applyCartPromo(pr)) {
                              setShowDiscountBox(false);
                            }
                          }}
                          className="min-h-[30px] px-2.5 rounded-lg bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#D97706]/40 text-[11px] font-bold text-[#78350F] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Gift className="w-3 h-3" />
                          <span>{pr.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-1">
                  {[
                    { label: '10%', type: 'PERCENT' as const, value: 10 },
                    { label: '15%', type: 'PERCENT' as const, value: 15 },
                    { label: 'Rp 5rb', type: 'NOMINAL' as const, value: 5000 },
                    { label: 'Rp 10rb', type: 'NOMINAL' as const, value: 10000 },
                  ].map((d) => (
                    <button
                      key={d.label}
                      type="button"
                      onClick={() => {
                        setCartDiscount({
                          type: d.type,
                          value: d.value,
                          label: `Diskon ${d.label}`,
                        });
                        setShowDiscountBox(false);
                      }}
                      className="min-h-[30px] px-2.5 rounded-lg bg-[#F5E6D3] hover:bg-[#E8D2B5] text-[11px] font-bold text-[#3E2723] cursor-pointer"
                    >
                      {d.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Tipe diskon manual"
                    value={customDiscType}
                    onChange={(e) =>
                      setCustomDiscType(e.target.value as DiscountType)
                    }
                    className="min-h-[34px] px-2 rounded-lg bg-[#FBF1E4] border border-[#D7C0A5] text-xs font-bold text-[#3E2723]"
                  >
                    <option value="PERCENT">%</option>
                    <option value="NOMINAL">Rp</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={customDiscVal}
                    onChange={(e) => setCustomDiscVal(e.target.value)}
                    placeholder={customDiscType === 'PERCENT' ? '10' : '5000'}
                    aria-label="Nilai diskon manual"
                    className="flex-1 min-w-0 min-h-[34px] px-2.5 rounded-lg bg-white border border-[#D7C0A5] text-xs font-mono-num font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = Number(customDiscVal) || 0;
                      if (val <= 0) return;
                      setCartDiscount({
                        type: customDiscType,
                        value: val,
                        label:
                          customDiscType === 'PERCENT'
                            ? `Diskon ${val}%`
                            : `Potongan ${formatRupiah(val)}`,
                      });
                      setCustomDiscVal('');
                      setShowDiscountBox(false);
                    }}
                    className="min-h-[34px] px-3 rounded-lg bg-[#6F4E37] text-white text-xs font-bold cursor-pointer"
                  >
                    Pakai
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowDiscountBox(true)}
                className="w-full min-h-[34px] px-3 rounded-xl bg-white/80 hover:bg-white border border-dashed border-[#C2A485] text-xs font-bold text-[#6F4E37] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Promo / Voucher / Diskon</span>
              </button>
            )}
          </div>
        )}

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-[#6D4C41]">
            <span>Subtotal</span>
            <span className="font-mono-num">{formatRupiah(subtotal)}</span>
          </div>
          {discountAmount > 0 && (
            <div className="flex items-center justify-between text-xs font-bold text-[#2E7D32]">
              <span>Diskon</span>
              <span className="font-mono-num">
                -{formatRupiah(discountAmount)}
              </span>
            </div>
          )}
          {serviceChargeAmount > 0 && (
            <div className="flex items-center justify-between text-xs font-bold text-[#6D4C41]">
              <span>Service ({storeSettings.serviceChargePercent}%)</span>
              <span className="font-mono-num">
                {formatRupiah(serviceChargeAmount)}
              </span>
            </div>
          )}
          {taxAmount > 0 && (
            <div className="flex items-center justify-between text-xs font-bold text-[#6D4C41]">
              <span>PPN ({storeSettings.taxRatePercent}%)</span>
              <span className="font-mono-num">{formatRupiah(taxAmount)}</span>
            </div>
          )}
          <div className="flex items-center justify-between pt-0.5">
            <span className="font-display font-bold text-base text-[#3E2723]">
              Total Tagihan
            </span>
            <span className="font-display font-extrabold text-2xl text-[#6F4E37] font-mono-num">
              {formatRupiah(total)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleHoldClick}
            className="min-h-[46px] px-3 rounded-xl bg-[#FFFBF5] border border-[#D7C0A5] hover:bg-[#FBF1E4] text-[#6F4E37] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <PauseCircle className="w-4 h-4 shrink-0" />
            <span>Hold Order</span>
          </button>

          <button
            type="button"
            onClick={handleVoidClick}
            className="min-h-[46px] px-3 rounded-xl bg-[#FFEBEE] border border-[#FFCDD2] hover:bg-[#E53935] hover:text-white text-[#C62828] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <XCircle className="w-4 h-4 shrink-0" />
            <span>Void / Batal</span>
          </button>
        </div>

        <button
          type="button"
          data-tour="pay-button"
          onClick={handlePayClick}
          className="w-full min-h-[56px] px-6 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-display font-extrabold text-lg flex items-center justify-between shadow-md transition-transform active:scale-[0.98] cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <CreditCard className="w-6 h-6" />
            <span>BAYAR</span>
          </span>
          <span className="font-mono-num">{formatRupiah(total)}</span>
        </button>
      </div>

      <ConfirmDialog
        isOpen={Boolean(itemToDelete)}
        title={`Hapus "${itemToDelete?.name}"?`}
        description="Item ini akan dihapus dari keranjang pesanan saat ini."
        confirmLabel="Ya, Hapus Item"
        cancelLabel="Batal"
        onCancel={() => setItemToDelete(null)}
        onConfirm={() => {
          if (itemToDelete) {
            removeCartItem(itemToDelete.cartItemId);
            pushToast('info', `${itemToDelete.name} dihapus dari keranjang.`);
          }
          setItemToDelete(null);
        }}
      />

      <ConfirmDialog
        isOpen={showVoidConfirm}
        title="Batalkan (Void) Pesanan Ini?"
        description="Seluruh item di keranjang akan dikosongkan dan dicatat sebagai pesanan dibatalkan."
        confirmLabel="Ya, Batalkan Pesanan"
        cancelLabel="Kembali ke Kasir"
        onCancel={() => setShowVoidConfirm(false)}
        onConfirm={() => {
          voidCurrentCart('Dibatalkan kasir');
          setShowVoidConfirm(false);
        }}
      />
    </aside>
  );
};
