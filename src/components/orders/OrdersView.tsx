import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Play,
  Receipt,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { usePosStore } from '../../store/usePosStore';
import { Order, OrderStatus, PaymentMethod } from '../../types/pos';
import { formatRupiah } from '../../utils/posLogic';
import { ConfirmDialog } from '../pos/ConfirmDialog';
import { ManagerPinModal } from '../pos/ManagerPinModal';
import { ReceiptModal } from '../pos/ReceiptModal';

type OrderFilter = 'ALL' | OrderStatus;

/**
 * Halaman Manajemen Pesanan, Retur/Refund & Void:
 * - Pesanan Ditunda (Hold), Selesai, Refund/Retur, dan Void
 * - Void transaksi selesai & Refund/Retur wajib otorisasi PIN Manajer/Owner + alasan
 */
export const OrdersView: React.FC = () => {
  const heldOrders = usePosStore((s) =>
    s.isTrainingMode ? s.trainingHeldOrders : s.heldOrders
  );
  const orders = usePosStore((s) =>
    s.isTrainingMode ? s.trainingOrders : s.orders
  );
  const resumeHeldOrder = usePosStore((s) => s.resumeHeldOrder);
  const voidOrder = usePosStore((s) => s.voidOrder);
  const refundOrderWithAuth = usePosStore((s) => s.refundOrderWithAuth);

  const [filter, setFilter] = useState<OrderFilter>('ALL');
  const [holdOrderToVoid, setHoldOrderToVoid] = useState<Order | null>(null);
  const [pinAuthAction, setPinAuthAction] = useState<{
    type: 'VOID' | 'REFUND';
    order: Order;
  } | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  const allOrders = useMemo(() => {
    const combined = [...heldOrders, ...orders];
    combined.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    if (filter === 'ALL') return combined;
    return combined.filter((o) => o.status === filter);
  }, [heldOrders, orders, filter]);

  const statusMeta = (status: OrderStatus) => {
    switch (status) {
      case OrderStatus.HOLD:
        return {
          label: 'Ditunda (Hold)',
          container: 'bg-[#FEF3C7] border-[#F59E0B]/40 text-[#92400E]',
          icon: <Clock className="w-4 h-4 shrink-0" />,
        };
      case OrderStatus.COMPLETED:
        return {
          label: 'Selesai Dibayar',
          container: 'bg-[#E8F5E9] border-[#4CAF50]/40 text-[#1B5E20]',
          icon: <CheckCircle2 className="w-4 h-4 shrink-0" />,
        };
      case OrderStatus.REFUNDED:
        return {
          label: 'Diretur (Refund)',
          container: 'bg-[#FEF3C7] border-[#D97706]/50 text-[#92400E]',
          icon: <RotateCcw className="w-4 h-4 shrink-0" />,
        };
      case OrderStatus.VOID:
        return {
          label: 'Dibatalkan (Void)',
          container: 'bg-[#FFEBEE] border-[#E53935]/40 text-[#B71C1C]',
          icon: <XCircle className="w-4 h-4 shrink-0" />,
        };
    }
  };

  return (
    <div className="h-full overflow-y-auto warm-scroll p-4 lg:p-6 pb-24 lg:pb-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header & Filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#3E2723]">
              Daftar Pesanan, Invoice & Retur
            </h1>
            <p className="text-sm text-[#6D4C41] mt-0.5">
              Lanjutkan pesanan Hold, cetak ulang invoice, atau proses Refund/Void dengan otorisasi PIN Manajer.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-[#FFFBF5] p-1.5 rounded-xl border border-[#E5D1B8]">
            {[
              { id: 'ALL' as const, label: 'Semua' },
              {
                id: OrderStatus.HOLD,
                label: `Hold (${heldOrders.length})`,
              },
              { id: OrderStatus.COMPLETED, label: 'Selesai' },
              { id: OrderStatus.REFUNDED, label: 'Refund' },
              { id: OrderStatus.VOID, label: 'Void' },
            ].map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[42px] px-3.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#6F4E37] text-white'
                      : 'text-[#5D4037] hover:bg-[#F5E6D3]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Daftar Kartu Pesanan */}
        {allOrders.length === 0 ? (
          <div className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-12 text-center flex flex-col items-center">
            <ClipboardList className="w-12 h-12 text-[#6F4E37]/40 mb-3" />
            <h3 className="font-display font-bold text-lg text-[#3E2723]">
              Belum ada pesanan di kategori ini
            </h3>
            <p className="text-sm text-[#6D4C41] mt-1">
              Transaksi baru atau pesanan Hold akan otomatis muncul di sini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {allOrders.map((order) => {
              const meta = statusMeta(order.status);
              const timeStr = new Date(order.updatedAt).toLocaleString(
                'id-ID',
                {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                }
              );

              return (
                <div
                  key={order.id}
                  className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display font-extrabold text-base sm:text-lg text-[#3E2723] font-mono-num">
                            {order.invoiceNumber || `#${order.orderNumber}`}
                          </span>
                          <span className="text-xs font-bold text-[#6D4C41]">
                            · #{order.orderNumber} · {order.orderType} · {order.customerLabel}
                          </span>
                        </div>
                        <div className="text-xs text-[#8D6E63] mt-0.5">
                          {timeStr} · Kasir: {order.cashierName}
                        </div>
                      </div>

                      <div
                        className={`px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 shrink-0 ${meta.container}`}
                      >
                        {meta.icon}
                        <span>{meta.label}</span>
                      </div>
                    </div>

                    {/* Ringkasan Item */}
                    <div className="bg-[#FBF1E4]/70 border border-[#E5D1B8] rounded-xl p-3 space-y-1.5">
                      {order.items.map((item) => (
                        <div
                          key={item.cartItemId}
                          className="flex items-center justify-between text-xs sm:text-sm"
                        >
                          <span className="font-semibold text-[#3E2723]">
                            {item.quantity}x {item.name}
                            {item.size ? ` (${item.size})` : ''}
                          </span>
                          <span className="font-bold text-[#6F4E37] font-mono-num">
                            {formatRupiah(item.unitPrice * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {order.paymentMethod === PaymentMethod.SPLIT &&
                      order.paymentSplits &&
                      order.paymentSplits.length > 0 && (
                        <div className="text-xs text-[#5D4037] font-mono-num">
                          Split Bill:{' '}
                          {order.paymentSplits
                            .map((s) => `${s.method} ${formatRupiah(s.amount)}`)
                            .join(' + ')}
                        </div>
                      )}

                    {order.voidReason && (
                      <p className="text-xs font-semibold text-[#B71C1C]">
                        Alasan Void: {order.voidReason}
                        {order.authorizedBy ? ` (Disetujui: ${order.authorizedBy})` : ''}
                      </p>
                    )}

                    {order.refundReason && (
                      <p className="text-xs font-semibold text-[#92400E]">
                        Alasan Retur/Refund: {order.refundReason}
                        {order.authorizedBy ? ` (Disetujui: ${order.authorizedBy})` : ''}
                      </p>
                    )}
                  </div>

                  {/* Footer Total & Tombol Aksi */}
                  <div className="pt-3 border-t border-[#E5D1B8] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#6D4C41]">
                        Total {order.paymentMethod ? `(${order.paymentMethod})` : ''}
                      </div>
                      <div className="font-display font-extrabold text-lg text-[#3E2723] font-mono-num">
                        {formatRupiah(order.total)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {order.status === OrderStatus.HOLD && (
                        <>
                          <button
                            type="button"
                            onClick={() => resumeHeldOrder(order.id)}
                            className="min-h-[44px] px-4 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
                          >
                            <Play className="w-4 h-4" />
                            <span>Lanjutkan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setHoldOrderToVoid(order)}
                            className="min-h-[44px] px-3.5 rounded-xl bg-[#FFEBEE] hover:bg-[#E53935] text-[#C62828] hover:text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                            <span>Void</span>
                          </button>
                        </>
                      )}

                      {order.status === OrderStatus.COMPLETED && (
                        <>
                          <button
                            type="button"
                            onClick={() => setReceiptOrder(order)}
                            className="min-h-[44px] px-3.5 rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
                          >
                            <Receipt className="w-4 h-4" />
                            <span>Struk</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPinAuthAction({ type: 'REFUND', order })
                            }
                            className="min-h-[44px] px-3.5 rounded-xl bg-[#FEF3C7] hover:bg-[#F59E0B] text-[#92400E] hover:text-white border border-[#F59E0B]/40 font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-4 h-4" />
                            <span>Refund</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPinAuthAction({ type: 'VOID', order })
                            }
                            className="min-h-[44px] px-3.5 rounded-xl bg-[#FFEBEE] hover:bg-[#E53935] text-[#C62828] hover:text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                            <span>Void</span>
                          </button>
                        </>
                      )}

                      {order.status === OrderStatus.REFUNDED && (
                        <button
                          type="button"
                          onClick={() => setReceiptOrder(order)}
                          className="min-h-[44px] px-3.5 rounded-xl bg-[#F5E6D3] text-[#3E2723] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <Receipt className="w-4 h-4" />
                          <span>Lihat Invoice</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Konfirmasi Void Pesanan Hold */}
      <ConfirmDialog
        isOpen={Boolean(holdOrderToVoid)}
        title={`Batalkan Pesanan Hold #${holdOrderToVoid?.orderNumber}?`}
        description="Pesanan tertunda ini akan dibatalkan dan dicatat sebagai Void."
        confirmLabel="Ya, Batalkan"
        cancelLabel="Kembali"
        onCancel={() => setHoldOrderToVoid(null)}
        onConfirm={() => {
          if (holdOrderToVoid) {
            voidOrder(holdOrderToVoid.id, 'Pesanan Hold dibatalkan kasir');
          }
          setHoldOrderToVoid(null);
        }}
      />

      {/* Otorisasi PIN Manajer/Owner untuk Void atau Refund Transaksi Selesai */}
      <ManagerPinModal
        isOpen={Boolean(pinAuthAction)}
        title={
          pinAuthAction?.type === 'REFUND'
            ? `Otorisasi Refund ${pinAuthAction.order.invoiceNumber || pinAuthAction.order.orderNumber}`
            : `Otorisasi Void ${pinAuthAction?.order.invoiceNumber || pinAuthAction?.order.orderNumber}`
        }
        description={
          pinAuthAction?.type === 'REFUND'
            ? 'Proses retur/refund akan mengembalikan stok barang ke batch FIFO dan tercatat permanen di Audit Log.'
            : 'Membatalkan transaksi yang sudah dibayar membutuhkan PIN Manajer/Owner dan alasan jelas.'
        }
        actionName={
          pinAuthAction?.type === 'REFUND' ? 'ORDER_REFUND' : 'ORDER_VOID'
        }
        recordId={pinAuthAction?.order.id}
        reasonPlaceholder="Contoh: Pelanggan retur barang / salah input nominal"
        onClose={() => setPinAuthAction(null)}
        onAuthorized={({ authorizedBy, reason }) => {
          if (!pinAuthAction) return;
          if (pinAuthAction.type === 'REFUND') {
            refundOrderWithAuth(pinAuthAction.order.id, reason, authorizedBy);
          } else {
            voidOrder(pinAuthAction.order.id, reason, authorizedBy);
          }
          setPinAuthAction(null);
        }}
      />

      {/* Preview Struk */}
      <ReceiptModal
        order={receiptOrder}
        onClose={() => setReceiptOrder(null)}
        onNewOrder={() => setReceiptOrder(null)}
      />
    </div>
  );
};
