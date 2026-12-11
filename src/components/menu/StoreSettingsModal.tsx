import React, { useEffect, useState } from 'react';
import {
  Check,
  FileSpreadsheet,
  ImagePlus,
  Landmark,
  Lock,
  Percent,
  Plus,
  QrCode,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { usePosStore } from '../../store/usePosStore';
import { BankAccount } from '../../types/pos';
import { isOwnerRole, sanitizeBankAccounts } from '../../utils/posLogic';

interface StoreSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Kompres foto QRIS secukupnya agar modul QR tetap tajam & mudah discan
 * namun ukuran payload tetap ringan untuk sinkronisasi antar perangkat.
 */
async function compressQrisImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar QRIS'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung'));
      img.onload = () => {
        const maxSize = 900;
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
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Modal Pengaturan Toko, Foto QRIS Toko, Rekening Bank (Khusus Owner),
 * Pajak (PPN/PB1), Service Charge, Penomoran Invoice, dan Info Struk 58mm.
 */
export const StoreSettingsModal: React.FC<StoreSettingsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const currentUser = usePosStore((s) => s.currentUser);
  const storeSettings = usePosStore((s) => s.storeSettings);
  const updateStoreSettings = usePosStore((s) => s.updateStoreSettings);
  const pushToast = usePosStore((s) => s.pushToast);

  const isOwner = isOwnerRole(currentUser?.role);

  const [storeName, setStoreName] = useState(storeSettings.storeName);
  const [tagline, setTagline] = useState(storeSettings.tagline);
  const [address, setAddress] = useState(storeSettings.address);
  const [phone, setPhone] = useState(storeSettings.phone);
  const [receiptFooter, setReceiptFooter] = useState(
    storeSettings.receiptFooter
  );
  const [qrisImageUrl, setQrisImageUrl] = useState(
    storeSettings.qrisImageUrl || ''
  );
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>(
    storeSettings.bankAccounts ?? []
  );
  const [taxEnabled, setTaxEnabled] = useState(storeSettings.taxEnabled);
  const [taxRatePercent, setTaxRatePercent] = useState(
    String(storeSettings.taxRatePercent)
  );
  const [serviceChargeEnabled, setServiceChargeEnabled] = useState(
    storeSettings.serviceChargeEnabled
  );
  const [serviceChargePercent, setServiceChargePercent] = useState(
    String(storeSettings.serviceChargePercent)
  );
  const [invoiceResetMonthly, setInvoiceResetMonthly] = useState(
    storeSettings.invoiceResetMonthly !== false
  );

  useEffect(() => {
    if (isOpen) {
      setStoreName(storeSettings.storeName);
      setTagline(storeSettings.tagline);
      setAddress(storeSettings.address);
      setPhone(storeSettings.phone);
      setReceiptFooter(storeSettings.receiptFooter);
      setQrisImageUrl(storeSettings.qrisImageUrl || '');
      setBankAccounts(
        (storeSettings.bankAccounts ?? []).map((b) => ({ ...b }))
      );
      setTaxEnabled(storeSettings.taxEnabled);
      setTaxRatePercent(String(storeSettings.taxRatePercent));
      setServiceChargeEnabled(storeSettings.serviceChargeEnabled);
      setServiceChargePercent(String(storeSettings.serviceChargePercent));
      setInvoiceResetMonthly(storeSettings.invoiceResetMonthly !== false);
    }
  }, [isOpen, storeSettings]);

  if (!isOpen) return null;

  const handleQrisFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressQrisImageToDataUrl(file);
      setQrisImageUrl(dataUrl);
      pushToast(
        'success',
        'Foto QRIS berhasil dipilih. Klik Simpan Pengaturan.'
      );
    } catch {
      pushToast(
        'error',
        'Gagal memproses foto QRIS. Gunakan file JPG atau PNG.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleAddBankAccount = () => {
    if (!isOwner || bankAccounts.length >= 6) return;
    setBankAccounts((prev) => [
      ...prev,
      {
        id: `bank-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        bankName: '',
        accountNumber: '',
        accountHolder: '',
      },
    ]);
  };

  const handleUpdateBankAccount = (
    id: string,
    field: keyof Omit<BankAccount, 'id'>,
    value: string
  ) => {
    if (!isOwner) return;
    setBankAccounts((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  };

  const handleRemoveBankAccount = (id: string) => {
    if (!isOwner) return;
    setBankAccounts((prev) => prev.filter((row) => row.id !== id));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateStoreSettings({
      storeName: storeName.trim() || 'Kasir UMKM Pro',
      tagline: tagline.trim() || 'Kasir Cepat · Stok FIFO · Laporan Aman',
      address: address.trim(),
      phone: phone.trim(),
      receiptFooter:
        receiptFooter.trim() ||
        'Terima kasih telah berbelanja! Simpan struk sebagai bukti sah.',
      qrisImageUrl: qrisImageUrl.trim(),
      ...(isOwner
        ? { bankAccounts: sanitizeBankAccounts(bankAccounts) }
        : {}),
      taxEnabled,
      taxRatePercent: Math.max(0, Math.min(50, Number(taxRatePercent) || 0)),
      serviceChargeEnabled,
      serviceChargePercent: Math.max(
        0,
        Math.min(30, Number(serviceChargePercent) || 0)
      ),
      invoiceResetMonthly,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#3E2723]/65 flex items-center justify-center p-2.5 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="store-settings-title"
    >
      <form
        onSubmit={handleSave}
        className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl animate-pop-in"
      >
        <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#F5E6D3]/80 border-b border-[#E5D1B8] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#6F4E37] text-white flex items-center justify-center">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="store-settings-title"
                className="font-display font-bold text-base sm:text-lg text-[#3E2723]"
              >
                Pengaturan Toko, Foto QRIS & Rekening
              </h2>
              <p className="text-xs text-[#6D4C41]">
                Atur info struk, foto QRIS usaha, rekening bank (khusus Owner), pajak & invoice.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-[#E5D1B8] text-[#6F4E37] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto warm-scroll p-4 sm:p-6 space-y-4">
          {/* Upload Foto QRIS Usaha Sendiri */}
          <div className="p-4 rounded-2xl bg-white border-2 border-[#E5D1B8] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#3E2723]">
                <QrCode className="w-4 h-4 text-[#6F4E37]" />
                <span>Foto QRIS Toko (Tampil Saat Bayar QRIS)</span>
              </div>

              <div className="flex items-center gap-2">
                <label className="min-h-[40px] px-3.5 rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-4 h-4" />
                  <span>
                    {qrisImageUrl ? 'Ganti Foto QRIS' : 'Upload Foto QRIS'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    aria-label="Upload Foto QRIS Toko"
                    onChange={handleQrisFileChange}
                    className="sr-only"
                  />
                </label>

                {qrisImageUrl && (
                  <button
                    type="button"
                    onClick={() => setQrisImageUrl('')}
                    aria-label="Hapus Foto QRIS"
                    className="min-h-[40px] px-3 rounded-xl bg-[#FFEBEE] hover:bg-[#FFCDD2] text-[#C62828] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>

            {qrisImageUrl ? (
              <div className="flex flex-col sm:flex-row items-center gap-3 p-3 rounded-xl bg-[#FBF1E4]/70 border border-[#E5D1B8]">
                <img
                  src={qrisImageUrl}
                  alt="Preview Foto QRIS Toko"
                  className="max-h-44 max-w-[180px] rounded-xl bg-white p-1.5 border border-[#D7C0A5] object-contain shadow-xs"
                />
                <div className="text-xs text-[#5D4037] space-y-1 text-center sm:text-left">
                  <p className="font-bold text-[#2E7D32]">
                    Foto QRIS usaha siap digunakan di layar pembayaran!
                  </p>
                  <p className="leading-relaxed">
                    Saat pelanggan memilih metode QRIS, foto QRIS ini akan langsung tampil agar bisa discan dari HP pelanggan.
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#6D4C41] leading-relaxed bg-[#FBF1E4]/60 p-3 rounded-xl border border-dashed border-[#D7C0A5]">
                Belum ada foto QRIS yang diupload. Klik tombol{' '}
                <strong>Upload Foto QRIS</strong> di atas untuk mengunggah gambar QRIS resmi usaha Anda (GoPay Merchant, QRIS BCA/BRI/Mandiri, Dana Bisnis, dll).
              </p>
            )}
          </div>

          {/* Rekening Bank Transfer Toko (Khusus Owner) */}
          <div className="p-4 rounded-2xl bg-white border-2 border-[#E5D1B8] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#3E2723]">
                <Landmark className="w-4 h-4 text-[#6F4E37]" />
                <span>Rekening Bank Transfer (Khusus Owner)</span>
              </div>

              {isOwner ? (
                <button
                  type="button"
                  onClick={handleAddBankAccount}
                  disabled={bankAccounts.length >= 6}
                  className="min-h-[38px] px-3 rounded-xl bg-[#A3B18A]/35 hover:bg-[#A3B18A]/55 disabled:opacity-45 border border-[#6E8254] text-[#1E2A16] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Rekening</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FEF3C7] border border-[#F59E0B]/40 text-[11px] font-bold text-[#92400E]">
                  <Lock className="w-3 h-3" />
                  <span>Terkunci (Hanya Owner)</span>
                </span>
              )}
            </div>

            {!isOwner && (
              <p className="text-xs font-semibold text-[#92400E] bg-[#FEF3C7]/60 p-2.5 rounded-xl border border-[#F59E0B]/30">
                Demi keamanan dana usaha, hanya akun dengan peran <strong>Owner</strong> yang dapat menambah, mengubah, atau menghapus nomor rekening bank tujuan transfer.
              </p>
            )}

            {bankAccounts.length === 0 ? (
              <p className="text-xs text-[#6D4C41] bg-[#FBF1E4]/60 p-3 rounded-xl border border-dashed border-[#D7C0A5]">
                {isOwner
                  ? 'Belum ada rekening bank terdaftar. Klik "Tambah Rekening" untuk menampilkan nomor rekening toko saat pelanggan bayar via Transfer.'
                  : 'Owner belum menambahkan rekening bank transfer untuk toko ini.'}
              </p>
            ) : isOwner ? (
              <div className="space-y-2.5">
                {bankAccounts.map((acc, idx) => (
                  <div
                    key={acc.id}
                    className="p-3 rounded-xl bg-[#FBF1E4]/70 border border-[#E5D1B8] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#6F4E37]">
                        Rekening #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveBankAccount(acc.id)}
                        aria-label={`Hapus rekening #${idx + 1}`}
                        className="min-h-[32px] px-2.5 rounded-lg bg-[#FFEBEE] hover:bg-[#FFCDD2] text-[#C62828] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        aria-label={`Nama Bank Rekening #${idx + 1}`}
                        value={acc.bankName}
                        onChange={(e) =>
                          handleUpdateBankAccount(acc.id, 'bankName', e.target.value)
                        }
                        placeholder="Bank (mis. BCA)"
                        className="min-h-[40px] px-3 rounded-lg bg-white border border-[#D7C0A5] text-xs font-bold text-[#3E2723]"
                      />
                      <input
                        type="text"
                        aria-label={`Nomor Rekening #${idx + 1}`}
                        value={acc.accountNumber}
                        onChange={(e) =>
                          handleUpdateBankAccount(
                            acc.id,
                            'accountNumber',
                            e.target.value
                          )
                        }
                        placeholder="No. Rekening"
                        className="min-h-[40px] px-3 rounded-lg bg-white border border-[#D7C0A5] text-xs font-mono-num font-bold text-[#3E2723]"
                      />
                      <input
                        type="text"
                        aria-label={`Atas Nama Rekening #${idx + 1}`}
                        value={acc.accountHolder}
                        onChange={(e) =>
                          handleUpdateBankAccount(
                            acc.id,
                            'accountHolder',
                            e.target.value
                          )
                        }
                        placeholder="Atas Nama (Pemilik)"
                        className="min-h-[40px] px-3 rounded-lg bg-white border border-[#D7C0A5] text-xs text-[#3E2723]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {bankAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="p-2.5 rounded-xl bg-[#FBF1E4]/70 border border-[#E5D1B8] flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#3E2723]">
                        {acc.bankName}
                      </div>
                      {acc.accountHolder && (
                        <div className="text-[11px] text-[#6D4C41]">
                          a.n. {acc.accountHolder}
                        </div>
                      )}
                    </div>
                    <div className="font-mono-num font-bold text-[#3E2723]">
                      {acc.accountNumber}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="set-store-name"
                className="block text-xs font-bold text-[#3E2723] mb-1"
              >
                Nama Usaha / Toko di Struk
              </label>
              <input
                id="set-store-name"
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Contoh: Kedai Kopi Nusantara"
                className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm font-bold text-[#3E2723]"
              />
            </div>
            <div>
              <label
                htmlFor="set-store-phone"
                className="block text-xs font-bold text-[#3E2723] mb-1"
              >
                No. WhatsApp / Telepon
              </label>
              <input
                id="set-store-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Contoh: 0812-xxxx-xxxx"
                className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm text-[#3E2723]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="set-store-address"
              className="block text-xs font-bold text-[#3E2723] mb-1"
            >
              Alamat Toko / Outlet
            </label>
            <input
              id="set-store-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Contoh: Jl. Merdeka No. 12, Bandung"
              className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm text-[#3E2723]"
            />
          </div>

          <div>
            <label
              htmlFor="set-receipt-footer"
              className="block text-xs font-bold text-[#3E2723] mb-1"
            >
              Catatan Kaki Struk (Footer)
            </label>
            <input
              id="set-receipt-footer"
              type="text"
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm text-[#3E2723]"
            />
          </div>

          {/* Pajak & Service Charge */}
          <div className="p-4 rounded-2xl bg-[#FBF1E4]/80 border border-[#E5D1B8] space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#6F4E37]">
              <Percent className="w-4 h-4" />
              <span>PPN / Pajak Resto & Biaya Layanan Otomatis</span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#3E2723] cursor-pointer">
                <input
                  type="checkbox"
                  checked={taxEnabled}
                  onChange={(e) => setTaxEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#6F4E37]"
                />
                <span>Aktifkan PPN / PB1</span>
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={50}
                  aria-label="Persentase pajak"
                  disabled={!taxEnabled}
                  value={taxRatePercent}
                  onChange={(e) => setTaxRatePercent(e.target.value)}
                  className="w-16 min-h-[38px] px-2 rounded-lg bg-white border border-[#D7C0A5] text-sm font-bold font-mono-num text-center disabled:opacity-50"
                />
                <span className="text-xs font-bold text-[#6D4C41]">%</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E5D1B8]">
              <label className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#3E2723] cursor-pointer">
                <input
                  type="checkbox"
                  checked={serviceChargeEnabled}
                  onChange={(e) => setServiceChargeEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#6F4E37]"
                />
                <span>Aktifkan Service Charge</span>
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={30}
                  aria-label="Persentase service charge"
                  disabled={!serviceChargeEnabled}
                  value={serviceChargePercent}
                  onChange={(e) => setServiceChargePercent(e.target.value)}
                  className="w-16 min-h-[38px] px-2 rounded-lg bg-white border border-[#D7C0A5] text-sm font-bold font-mono-num text-center disabled:opacity-50"
                />
                <span className="text-xs font-bold text-[#6D4C41]">%</span>
              </div>
            </div>
          </div>

          {/* Penomoran Invoice Otomatis */}
          <div className="p-4 rounded-2xl bg-[#FBF1E4]/80 border border-[#E5D1B8] space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#6F4E37]">
              <FileSpreadsheet className="w-4 h-4" />
              <span>Penomoran Invoice Otomatis (INV-YYYYMM-XXXX)</span>
            </div>
            <label className="flex items-start gap-2.5 text-xs text-[#3E2723] font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={invoiceResetMonthly}
                onChange={(e) => setInvoiceResetMonthly(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#6F4E37]"
              />
              <span>
                Reset nomor urut invoice otomatis setiap pergantian bulan
              </span>
            </label>
          </div>
        </div>

        <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#F5E6D3]/70 border-t border-[#E5D1B8] flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-[#D7C0A5] bg-white text-sm font-bold text-[#3E2723] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="min-h-[44px] px-5 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-display font-bold text-sm inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Simpan Pengaturan</span>
          </button>
        </div>
      </form>
    </div>
  );
};
