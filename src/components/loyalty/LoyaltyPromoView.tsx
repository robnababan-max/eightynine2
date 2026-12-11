import React, { useMemo, useState } from 'react';
import {
  Gift,
  History,
  Lock,
  Plus,
  Search,
  Sparkles,
  Tag,
  Ticket,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { usePosStore } from '../../store/usePosStore';
import { Customer, PromoType } from '../../types/pos';
import {
  canManageInventoryAndPromos,
  formatRupiah,
  isPromoActiveAt,
} from '../../utils/posLogic';

const DAY_LABELS = [
  { id: 0, label: 'Min' },
  { id: 1, label: 'Sen' },
  { id: 2, label: 'Sel' },
  { id: 3, label: 'Rab' },
  { id: 4, label: 'Kam' },
  { id: 5, label: 'Jum' },
  { id: 6, label: 'Sab' },
];

/**
 * Halaman Membership, Poin Loyalitas, Voucher & Manajemen Promo.
 */
export const LoyaltyPromoView: React.FC = () => {
  const currentUser = usePosStore((s) => s.currentUser);
  const customers = usePosStore((s) =>
    s.isTrainingMode ? s.trainingCustomers : s.customers
  );
  const promos = usePosStore((s) =>
    s.isTrainingMode ? s.trainingPromos : s.promos
  );
  const orders = usePosStore((s) =>
    s.isTrainingMode ? s.trainingOrders : s.orders
  );
  const products = usePosStore((s) =>
    s.isTrainingMode ? s.trainingMenuItems : s.menuItems
  );
  const addCustomer = usePosStore((s) => s.addCustomer);
  const redeemCustomerPoints = usePosStore((s) => s.redeemCustomerPoints);
  const addPromo = usePosStore((s) => s.addPromo);
  const togglePromo = usePosStore((s) => s.togglePromo);
  const deletePromo = usePosStore((s) => s.deletePromo);
  const pushToast = usePosStore((s) => s.pushToast);

  const canManage = canManageInventoryAndPromos(currentUser?.role);

  const [subTab, setSubTab] = useState<'CUSTOMERS' | 'PROMOS'>('CUSTOMERS');
  const [search, setSearch] = useState('');

  // Form Pelanggan Baru
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [selectedHistoryCustomer, setSelectedHistoryCustomer] =
    useState<Customer | null>(null);

  // Form Promo Baru
  const [promoName, setPromoName] = useState('');
  const [promoType, setPromoType] = useState<PromoType>('PERCENT');
  const [promoValue, setPromoValue] = useState('15');
  const [promoMinSpend, setPromoMinSpend] = useState('0');
  const [buyProductId, setBuyProductId] = useState(products[0]?.id || '');
  const [rewardProductId, setRewardProductId] = useState(products[0]?.id || '');
  const [activeDays, setActiveDays] = useState<number[]>([]);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const customerOrders = useMemo(() => {
    if (!selectedHistoryCustomer) return [];
    return orders.filter(
      (o) =>
        o.customerId === selectedHistoryCustomer.id ||
        o.customerName?.toLowerCase() ===
          selectedHistoryCustomer.name.toLowerCase()
    );
  }, [orders, selectedHistoryCustomer]);

  const handleAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim() || !custPhone.trim()) {
      pushToast('error', 'Nama dan nomor HP pelanggan wajib diisi.');
      return;
    }
    addCustomer({ name: custName, phone: custPhone });
    setCustName('');
    setCustPhone('');
  };

  const handleToggleDay = (dayId: number) => {
    setActiveDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]
    );
  };

  const handleCreatePromo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoName.trim()) {
      pushToast('error', 'Nama promo wajib diisi.');
      return;
    }
    const numericVal = Number(promoValue.replace(/\D/g, '')) || 0;
    const numericMinSpend = Number(promoMinSpend.replace(/\D/g, '')) || 0;

    addPromo({
      name: promoName.trim(),
      type: promoType,
      value: promoType === 'BOGO' ? 0 : numericVal,
      buyProductId: promoType === 'BOGO' ? buyProductId || undefined : undefined,
      rewardProductId:
        promoType === 'BOGO' || promoType === 'PWP'
          ? rewardProductId || undefined
          : undefined,
      minSpend: numericMinSpend > 0 ? numericMinSpend : undefined,
      activeDays: activeDays.length > 0 ? activeDays : undefined,
      startTime: startTime || undefined,
      endTime: endTime || undefined,
      isActive: true,
    });

    setPromoName('');
    setPromoValue('15');
    setPromoMinSpend('0');
    setActiveDays([]);
    setStartTime('');
    setEndTime('');
  };

  return (
    <div className="h-full overflow-y-auto warm-scroll p-3 sm:p-4 lg:p-6 pb-24 lg:pb-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header & Switch Sub-tab */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#3E2723]">
              Membership, Poin Loyalitas & Promo
            </h1>
            <p className="text-xs sm:text-sm text-[#6D4C41] mt-0.5">
              Kelola data pelanggan, tukar poin menjadi voucher diskon, serta atur promo terjadwal.
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-[#FFFBF5] p-1 rounded-xl border border-[#E5D1B8] self-start">
            <button
              type="button"
              onClick={() => setSubTab('CUSTOMERS')}
              className={`min-h-[42px] px-4 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                subTab === 'CUSTOMERS'
                  ? 'bg-[#6F4E37] text-white'
                  : 'text-[#5D4037] hover:bg-[#F5E6D3]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Pelanggan ({customers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('PROMOS')}
              className={`min-h-[42px] px-4 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                subTab === 'PROMOS'
                  ? 'bg-[#6F4E37] text-white'
                  : 'text-[#5D4037] hover:bg-[#F5E6D3]'
              }`}
            >
              <Tag className="w-4 h-4" />
              <span>Manajemen Promo ({promos.length})</span>
            </button>
          </div>
        </div>

        {subTab === 'CUSTOMERS' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Form Tambah Member */}
            <div className="lg:col-span-4 bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-5 space-y-4 h-fit">
              <div className="flex items-center gap-2 text-sm font-display font-bold text-[#3E2723]">
                <UserPlus className="w-4 h-4 text-[#6F4E37]" />
                <span>Daftarkan Member Baru</span>
              </div>
              <form onSubmit={handleAddCustomer} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-[#3E2723] mb-1">
                    Nama Pelanggan *
                  </label>
                  <input
                    type="text"
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    placeholder="Contoh: Ibu Sari"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#3E2723] mb-1">
                    No. WhatsApp / HP *
                  </label>
                  <input
                    type="tel"
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm font-mono-num"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[46px] rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Simpan Member</span>
                </button>
              </form>
              <p className="text-[11px] text-[#6D4C41] leading-relaxed">
                Pelanggan mendapat <strong>1 poin</strong> setiap belanja kelipatan Rp 10.000. Setiap <strong>10 poin</strong> dapat ditukar voucher potongan Rp 5.000.
              </p>
            </div>

            {/* Daftar Pelanggan & Penukaran Poin */}
            <div className="lg:col-span-8 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama atau nomor HP pelanggan..."
                  className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-[#FFFBF5] border border-[#E5D1B8] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredCustomers.map((c) => {
                  const activeVouchers = c.vouchers.filter((v) => !v.isUsed);
                  return (
                    <div
                      key={c.id}
                      className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display font-bold text-base text-[#3E2723]">
                            {c.name}
                          </h3>
                          <p className="text-xs font-mono-num text-[#6D4C41]">
                            {c.phone}
                          </p>
                        </div>
                        <div className="text-right">
                          <div className="font-display font-extrabold text-lg text-[#6F4E37] font-mono-num">
                            {c.points} Poin
                          </div>
                          <div className="text-[11px] text-[#8D6E63] font-mono-num">
                            {c.visitCount}x belanja · {formatRupiah(c.totalSpent)}
                          </div>
                        </div>
                      </div>

                      {activeVouchers.length > 0 && (
                        <div className="p-2.5 rounded-xl bg-[#E8F5E9]/70 border border-[#4CAF50]/30 space-y-1">
                          <div className="text-[11px] font-bold text-[#1B5E20] flex items-center gap-1">
                            <Ticket className="w-3.5 h-3.5" />
                            <span>Voucher Aktif ({activeVouchers.length}):</span>
                          </div>
                          {activeVouchers.map((v) => (
                            <div
                              key={v.code}
                              className="text-xs font-mono-num font-bold text-[#1B5E20] flex justify-between"
                            >
                              <span>{v.code}</span>
                              <span>-{formatRupiah(v.discountAmount)}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="pt-2 border-t border-[#E5D1B8]/70 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={c.points < 10}
                          onClick={() => redeemCustomerPoints(c.id, 10)}
                          className="min-h-[38px] px-3 rounded-lg bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#F59E0B]/40 text-[#92400E] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
                        >
                          <Gift className="w-3.5 h-3.5" />
                          <span>Tukar 10 Poin → Voucher Rp 5rb</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedHistoryCustomer(c)}
                          className="min-h-[38px] px-3 rounded-lg bg-[#F5E6D3]/70 hover:bg-[#F5E6D3] text-[#3E2723] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>Riwayat</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Tab Manajemen Promo */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-5 space-y-4 h-fit">
              <div className="flex items-center gap-2 text-sm font-display font-bold text-[#3E2723]">
                <Sparkles className="w-4 h-4 text-[#D97706]" />
                <span>Buat Promo Baru</span>
              </div>

              {!canManage ? (
                <div className="p-3.5 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 text-xs font-bold text-[#92400E] flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    Hanya Manajer/Owner yang dapat membuat atau menghapus promo.
                  </span>
                </div>
              ) : (
                <form onSubmit={handleCreatePromo} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-[#3E2723] mb-1">
                      Nama Promo *
                    </label>
                    <input
                      type="text"
                      value={promoName}
                      onChange={(e) => setPromoName(e.target.value)}
                      placeholder="Contoh: Happy Hour Jumat / Beli 1 Gratis 1"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#3E2723] mb-1">
                      Jenis Promo
                    </label>
                    <select
                      value={promoType}
                      onChange={(e) =>
                        setPromoType(e.target.value as PromoType)
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm font-bold"
                    >
                      <option value="PERCENT">Diskon Persen (%)</option>
                      <option value="NOMINAL">Potongan Nominal (Rp)</option>
                      <option value="BOGO">Buy 1 Get 1 (Gratis Produk)</option>
                      <option value="PWP">
                        Purchase With Purchase (Tebus Murah)
                      </option>
                    </select>
                  </div>

                  {promoType !== 'BOGO' && (
                    <div>
                      <label className="block text-xs font-bold text-[#3E2723] mb-1">
                        {promoType === 'PERCENT'
                          ? 'Persentase Diskon (%)'
                          : promoType === 'NOMINAL'
                            ? 'Nominal Potongan (Rp)'
                            : 'Harga Khusus Tebus Murah (Rp)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={promoValue}
                        onChange={(e) => setPromoValue(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm font-mono-num font-bold"
                      />
                    </div>
                  )}

                  {promoType === 'BOGO' && (
                    <div>
                      <label className="block text-xs font-bold text-[#3E2723] mb-1">
                        Produk Syarat Dibeli
                      </label>
                      <select
                        value={buyProductId}
                        onChange={(e) => setBuyProductId(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {(promoType === 'BOGO' || promoType === 'PWP') && (
                    <div>
                      <label className="block text-xs font-bold text-[#3E2723] mb-1">
                        Produk Bonus / Tebus Murah
                      </label>
                      <select
                        value={rewardProductId}
                        onChange={(e) => setRewardProductId(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({formatRupiah(p.price)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-[#3E2723] mb-1">
                      Minimal Belanja (Rp, 0 = tanpa syarat)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={promoMinSpend}
                      onChange={(e) => setPromoMinSpend(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm font-mono-num"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-bold text-[#3E2723] mb-1.5">
                      Hari Berlaku (kosongkan = setiap hari)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {DAY_LABELS.map((d) => {
                        const selected = activeDays.includes(d.id);
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => handleToggleDay(d.id)}
                            className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold border cursor-pointer ${
                              selected
                                ? 'bg-[#6F4E37] border-[#6F4E37] text-white'
                                : 'bg-white border-[#D7C0A5] text-[#5D4037]'
                            }`}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-[#3E2723] mb-1">
                        Jam Mulai (Opsional)
                      </label>
                      <input
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-full min-h-[40px] px-2.5 rounded-xl bg-white border border-[#D7C0A5] text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3E2723] mb-1">
                        Jam Selesai
                      </label>
                      <input
                        type="time"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="w-full min-h-[40px] px-2.5 rounded-xl bg-white border border-[#D7C0A5] text-xs font-mono-num"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[46px] rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Simpan Promo</span>
                  </button>
                </form>
              )}
            </div>

            <div className="lg:col-span-7 space-y-3">
              {promos.map((p) => {
                const liveActive = isPromoActiveAt(p);
                return (
                  <div
                    key={p.id}
                    className="bg-[#FFFBF5] border border-[#E5D1B8] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-bold text-base text-[#3E2723]">
                          {p.name}
                        </span>
                        <span
                          className={`text-[11px] font-bold ${
                            liveActive ? 'text-[#2E7D32]' : 'text-[#8D6E63]'
                          }`}
                        >
                          · {liveActive ? 'Aktif Sekarang' : 'Nonaktif / Di Luar Jadwal'}
                        </span>
                      </div>
                      <div className="text-xs text-[#6D4C41]">
                        Tipe: <strong>{p.type}</strong>
                        {p.type === 'PERCENT' && ` (${p.value}%)`}
                        {p.type === 'NOMINAL' && ` (${formatRupiah(p.value)})`}
                        {p.type === 'PWP' &&
                          ` (Tebus ${formatRupiah(p.value)})`}
                        {p.minSpend ? ` · Min. ${formatRupiah(p.minSpend)}` : ''}
                      </div>
                      {(p.activeDays?.length || p.startTime) && (
                        <div className="text-[11px] text-[#8D6E63] font-mono-num">
                          Jadwal:{' '}
                          {p.activeDays?.length
                            ? p.activeDays
                                .map(
                                  (d) =>
                                    DAY_LABELS.find((dl) => dl.id === d)?.label
                                )
                                .join(', ')
                            : 'Setiap hari'}{' '}
                          {p.startTime && p.endTime
                            ? `(${p.startTime} - ${p.endTime})`
                            : ''}
                        </div>
                      )}
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePromo(p.id)}
                          className={`min-h-[38px] px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                            p.isActive
                              ? 'bg-[#E8F5E9] border-[#4CAF50]/40 text-[#1B5E20]'
                              : 'bg-white border-[#D7C0A5] text-[#6D4C41]'
                          }`}
                        >
                          {p.isActive ? 'Aktif' : 'Nonaktif'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePromo(p.id)}
                          aria-label={`Hapus promo ${p.name}`}
                          className="min-h-[38px] min-w-[38px] rounded-lg bg-[#FFEBEE] hover:bg-[#E53935] text-[#C62828] hover:text-white flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Modal Riwayat Belanja Pelanggan */}
      {selectedHistoryCustomer && (
        <div
          className="fixed inset-0 z-50 bg-[#3E2723]/65 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-lg w-full max-h-[82vh] flex flex-col overflow-hidden shadow-2xl animate-pop-in">
            <div className="px-5 py-3.5 bg-[#F5E6D3]/80 border-b border-[#E5D1B8] flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-base text-[#3E2723]">
                  Riwayat Belanja: {selectedHistoryCustomer.name}
                </h3>
                <p className="text-xs text-[#6D4C41]">
                  {selectedHistoryCustomer.phone} · {selectedHistoryCustomer.points} poin tersedia
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHistoryCustomer(null)}
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white border border-[#E5D1B8] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
              {customerOrders.length === 0 ? (
                <p className="text-sm text-[#6D4C41]">
                  Belum ada riwayat transaksi tercatat untuk member ini.
                </p>
              ) : (
                customerOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-3 rounded-xl bg-white border border-[#E5D1B8] flex items-center justify-between text-xs sm:text-sm"
                  >
                    <div>
                      <div className="font-bold text-[#3E2723] font-mono-num">
                        {ord.invoiceNumber || `#${ord.orderNumber}`}
                      </div>
                      <div className="text-[11px] text-[#8D6E63]">
                        {new Date(ord.createdAt).toLocaleString('id-ID')} ·{' '}
                        {ord.items.length} item
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-[#6F4E37] font-mono-num">
                        {formatRupiah(ord.total)}
                      </div>
                      {ord.pointsEarned && (
                        <div className="text-[11px] text-[#2E7D32] font-bold">
                          +{ord.pointsEarned} poin
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
