import React, { useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  Copy,
  PlusCircle,
  Printer,
  Receipt,
  X,
} from 'lucide-react';
import { usePosStore } from '../../store/usePosStore';
import { Order, PaymentMethod } from '../../types/pos';
import { buildReceiptShareText, formatRupiah } from '../../utils/posLogic';

interface ReceiptModalProps {
  order: Order | null;
  onClose: () => void;
  onNewOrder: () => void;
}

/**
 * Preview Struk Thermal 58mm sebelum cetak + Tiket Dapur + Salin Struk Digital + tombol Pesan Baru.
 */
export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  order,
  onClose,
  onNewOrder,
}) => {
  const storeSettings = usePosStore((s) => s.storeSettings);
  const pushToast = usePosStore((s) => s.pushToast);
  const [viewMode, setViewMode] = useState<'CUSTOMER' | 'KITCHEN'>('CUSTOMER');

  if (!order) return null;

  const formattedDate = new Date(order.createdAt).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const handlePrint = () => {
    window.print();
  };

  const handleCopyReceipt = async () => {
    try {
      const text = buildReceiptShareText(order, storeSettings);
      await navigator.clipboard.writeText(text);
      pushToast('success', 'Struk digital disalin! Siap dikirim ke WhatsApp pelanggan.');
    } catch {
      pushToast('info', 'Tekan Cetak untuk mencetak atau simpan PDF.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#3E2723]/65 flex items-center justify-center p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-md w-full max-h-[94vh] flex flex-col overflow-hidden shadow-2xl animate-pop-in">
        <div className="no-print shrink-0 px-4 sm:px-5 py-3.5 bg-[#E8F5E9] border-b border-[#C8E6C9] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[#1B5E20]">
            <CheckCircle2 className="w-6 h-6 text-[#4CAF50] shrink-0" />
            <div>
              <h3
                id="receipt-modal-title"
                className="font-display font-bold text-base"
              >
                Transaksi Selesai!
              </h3>
              <p className="text-xs font-semibold opacity-90">
                Invoice {order.invoiceNumber || order.orderNumber} siap cetak
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup preview struk"
            className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-black/5 flex items-center justify-center text-[#1B5E20] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="no-print shrink-0 px-4 pt-3 bg-[#F5E6D3]/50 flex justify-center">
          <div className="inline-grid grid-cols-2 gap-1 p-1 rounded-xl bg-white border border-[#E5D1B8]">
            <button
              type="button"
              onClick={() => setViewMode('CUSTOMER')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                viewMode === 'CUSTOMER'
                  ? 'bg-[#6F4E37] text-white'
                  : 'text-[#5D4037] hover:bg-[#FBF1E4]'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Struk Pelanggan</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('KITCHEN')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                viewMode === 'KITCHEN'
                  ? 'bg-[#6F4E37] text-white'
                  : 'text-[#5D4037] hover:bg-[#FBF1E4]'
              }`}
            >
              <ChefHat className="w-3.5 h-3.5" />
              <span>Tiket Dapur</span>
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 p-4 sm:p-5 bg-[#F5E6D3]/50 flex justify-center overflow-y-auto warm-scroll">
          {viewMode === 'CUSTOMER' ? (
            <div className="print-only-receipt w-[240px] bg-white border border-[#E5D1B8] rounded-lg p-4 shadow-sm font-mono-num text-[11px] text-[#1F1F1F] leading-relaxed self-start">
              <div className="text-center border-b border-dashed border-[#999] pb-2.5 mb-2.5">
                <div className="font-display font-extrabold text-sm tracking-wide">
                  {storeSettings.storeName}
                </div>
                <div className="text-[10px] text-[#555]">
                  {storeSettings.tagline}
                </div>
                <div className="text-[10px] text-[#555] mt-0.5">
                  {storeSettings.address}
                </div>
                {storeSettings.phone && (
                  <div className="text-[10px] text-[#555]">
                    WA: {storeSettings.phone}
                  </div>
                )}
              </div>

              <div className="space-y-0.5 text-[10px] border-b border-dashed border-[#999] pb-2 mb-2">
                {order.invoiceNumber && (
                  <div className="flex justify-between">
                    <span>Invoice</span>
                    <span className="font-bold">{order.invoiceNumber}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>No. Order</span>
                  <span className="font-bold">{order.orderNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tanggal</span>
                  <span>{formattedDate}</span>
                </div>
                <div className="flex justify-between">
                  <span>Pelanggan</span>
                  <span>
                    {order.orderType} ({order.customerLabel})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Kasir</span>
                  <span>{order.cashierName}</span>
                </div>
              </div>

              <div className="space-y-1.5 border-b border-dashed border-[#999] pb-2 mb-2">
                {order.items.map((item) => (
                  <div key={item.cartItemId}>
                    <div className="font-bold">{item.name}</div>
                    {(item.size || item.temp || item.extraShot) && (
                      <div className="text-[9px] text-[#555]">
                        {[
                          item.size,
                          item.temp,
                          item.extraShot ? 'Extra Shot' : null,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </div>
                    )}
                    {item.notes && (
                      <div className="text-[9px] text-[#555] italic">
                        * {item.notes}
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>
                        {item.quantity} x {formatRupiah(item.unitPrice)}
                      </span>
                      <span className="font-bold">
                        {formatRupiah(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-1 border-b border-dashed border-[#999] pb-2 mb-2">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatRupiah(order.subtotal)}</span>
                </div>
                {order.discountAmount && order.discountAmount > 0 && (
                  <div className="flex justify-between">
                    <span>Diskon</span>
                    <span>-{formatRupiah(order.discountAmount)}</span>
                  </div>
                )}
                {order.serviceChargeAmount && order.serviceChargeAmount > 0 && (
                  <div className="flex justify-between">
                    <span>Layanan</span>
                    <span>{formatRupiah(order.serviceChargeAmount)}</span>
                  </div>
                )}
                {order.taxAmount && order.taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span>PPN</span>
                    <span>{formatRupiah(order.taxAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-xs font-bold pt-0.5">
                  <span>TOTAL</span>
                  <span>{formatRupiah(order.total)}</span>
                </div>
                {order.paymentMethod === PaymentMethod.SPLIT &&
                order.paymentSplits?.length ? (
                  order.paymentSplits.map((sp, i) => (
                    <div key={i} className="flex justify-between">
                      <span>Bayar ({sp.method})</span>
                      <span>{formatRupiah(sp.amount)}</span>
                    </div>
                  ))
                ) : (
                  <div className="flex justify-between">
                    <span>Bayar ({order.paymentMethod})</span>
                    <span>
                      {order.paymentMethod === PaymentMethod.CASH &&
                      order.cashReceived !== undefined
                        ? formatRupiah(order.cashReceived)
                        : formatRupiah(order.total)}
                    </span>
                  </div>
                )}
                {order.changeAmount !== undefined && order.changeAmount > 0 && (
                  <div className="flex justify-between font-bold">
                    <span>Kembalian</span>
                    <span>{formatRupiah(order.changeAmount)}</span>
                  </div>
                )}
                {order.pointsEarned && order.pointsEarned > 0 && (
                  <div className="flex justify-between text-[10px] font-bold pt-0.5">
                    <span>Poin Member</span>
                    <span>+{order.pointsEarned} Poin</span>
                  </div>
                )}
              </div>

              <div className="text-center text-[10px] text-[#555] pt-1">
                <div>{storeSettings.receiptFooter}</div>
              </div>
            </div>
          ) : (
            <div className="print-only-receipt w-[240px] bg-white border border-[#E5D1B8] rounded-lg p-4 shadow-sm font-mono-num text-[11px] text-[#1F1F1F] leading-relaxed self-start">
              <div className="text-center border-b-2 border-dashed border-[#333] pb-2 mb-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider">
                  Tiket Dapur / Barista
                </div>
                <div className="font-display font-extrabold text-xl mt-0.5">
                  #{order.orderNumber}
                </div>
                <div className="text-xs font-bold mt-0.5">
                  {order.orderType.toUpperCase()} · {order.customerLabel}
                </div>
                <div className="text-[10px] text-[#555]">{formattedDate}</div>
              </div>

              <div className="space-y-2.5">
                {order.items.map((item) => (
                  <div
                    key={item.cartItemId}
                    className="border-b border-dotted border-[#BBB] pb-2"
                  >
                    <div className="font-display font-extrabold text-sm">
                      {item.quantity}x {item.name}
                    </div>
                    {(item.size || item.temp || item.extraShot) && (
                      <div className="text-xs font-bold mt-0.5">
                        [
                        {[
                          item.size,
                          item.temp,
                          item.extraShot ? '+ EXTRA SHOT' : null,
                        ]
                          .filter(Boolean)
                          .join(' / ')}
                        ]
                      </div>
                    )}
                    {item.notes && (
                      <div className="text-xs font-bold mt-0.5 underline">
                        CATATAN: {item.notes}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="no-print shrink-0 p-3.5 sm:p-4 bg-[#FFFBF5] border-t border-[#E5D1B8] flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyReceipt}
            title="Salin teks struk digital untuk dikirim lewat WhatsApp"
            className="min-h-[48px] px-3.5 rounded-xl border border-[#D7C0A5] bg-white hover:bg-[#F5E6D3] text-[#3E2723] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-4 h-4" />
            <span>Kirim Digital</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 min-h-[48px] px-3.5 rounded-xl border-2 border-[#6F4E37] bg-white hover:bg-[#F5E6D3] text-[#6F4E37] font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>Cetak Thermal</span>
          </button>

          <button
            type="button"
            onClick={onNewOrder}
            className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 shrink-0" />
            <span>Pesan Baru</span>
          </button>
        </div>
      </div>
    </div>
  );
};
