import React, { useCallback, useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Store,
  User,
  UserPlus,
} from 'lucide-react';
import { AuthUser } from '../../types/pos';
import {
  bootstrapFirstAdmin,
  fetchAuthStatus,
  loginWithCredentials,
  registerAccount,
} from '../../utils/authClient';
import { BrandLogo } from '../BrandLogo';

interface LoginScreenProps {
  onSuccess: (token: string, user: AuthUser, isFirstSetup?: boolean) => void;
}

type AuthTabMode = 'LOGIN' | 'REGISTER';

/**
 * Halaman Login & Daftar Akun Kasir UMKM Pro.
 * - Menyediakan tab "Masuk" dan "Daftar Akun" yang selalu tersedia.
 * - Jika database masih kosong (0 akun), pendaftaran pertama otomatis menjadi Owner + PIN Keuangan.
 * - Jika sudah ada Owner, tab Daftar Akun mendaftarkan akun baru sebagai Kasir (least privilege).
 */
export const LoginScreen: React.FC<LoginScreenProps> = ({ onSuccess }) => {
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [mode, setMode] = useState<AuthTabMode>('LOGIN');
  const [hasUserSelectedTab, setHasUserSelectedTab] = useState(false);

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [financePin, setFinancePin] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const refreshStatus = useCallback(
    async (applyDefaultTab: boolean) => {
      try {
        const status = await fetchAuthStatus();
        setNeedsSetup(status.needsSetup);
        if (applyDefaultTab) {
          setMode(status.needsSetup ? 'REGISTER' : 'LOGIN');
        }
      } catch {
        // Pertahankan state terakhir bila gagal cek status
      } finally {
        setCheckingStatus(false);
      }
    },
    []
  );

  useEffect(() => {
    void refreshStatus(true);
  }, [refreshStatus]);

  const switchMode = (nextMode: AuthTabMode) => {
    setHasUserSelectedTab(true);
    setMode(nextMode);
    setErrorMsg('');
    setInfoMsg('');
    void refreshStatus(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanUsername = username.trim();
    if (!cleanUsername) {
      setErrorMsg('Isi username terlebih dahulu ya.');
      return;
    }
    if (!password) {
      setErrorMsg('Isi password terlebih dahulu ya.');
      return;
    }

    const isRegister = mode === 'REGISTER';

    if (isRegister) {
      if (password.length < 4) {
        setErrorMsg('Password minimal 4 karakter agar akun kasir aman.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Konfirmasi password belum sama. Coba ketik ulang.');
        return;
      }
      if (needsSetup && !/^\d{4,8}$/.test(financePin.trim())) {
        setErrorMsg('PIN Laporan Keuangan harus 4–8 digit angka (misal: 123456).');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (isRegister) {
        if (needsSetup) {
          try {
            const res = await bootstrapFirstAdmin({
              username: cleanUsername,
              displayName: displayName.trim() || 'Owner Toko',
              password,
              financePin: financePin.trim(),
            });
            onSuccess(res.token, res.user, true);
            return;
          } catch (bootstrapErr) {
            const msg =
              bootstrapErr instanceof Error ? bootstrapErr.message : '';
            if (msg.toLowerCase().includes('sudah tersedia')) {
              await refreshStatus(false);
              setInfoMsg(
                'Akun Owner sudah ada di server. Anda bisa langsung Masuk di tab Masuk atau daftar sebagai Kasir di bawah.'
              );
              setIsSubmitting(false);
              return;
            }
            throw bootstrapErr;
          }
        } else {
          const res = await registerAccount({
            username: cleanUsername,
            displayName: displayName.trim() || cleanUsername,
            password,
          });
          onSuccess(res.token, res.user, false);
        }
      } else {
        const res = await loginWithCredentials({
          username: cleanUsername,
          password,
        });
        onSuccess(res.token, res.user, false);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal masuk ke sistem kasir.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const isRegister = mode === 'REGISTER';

  return (
    <div className="min-h-screen w-screen bg-[#F5E6D3] text-[#3E2723] flex items-center justify-center p-4 overflow-y-auto warm-scroll">
      <div className="w-full max-w-md bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-3xl shadow-2xl overflow-hidden animate-pop-in">
        {/* Header Brand */}
        <div className="px-6 py-5 bg-[#6F4E37] text-[#FFFBF5] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FFFBF5] text-[#6F4E37] flex items-center justify-center shadow-sm">
              <Store className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display font-extrabold text-lg tracking-wide leading-tight">
                Kasir UMKM Pro
              </h1>
              <p className="text-xs text-[#F5E6D3] font-medium">
                POS Real-Time · Stok FIFO · Laporan Aman
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setCheckingStatus(true);
              void refreshStatus(!hasUserSelectedTab);
            }}
            title="Segarkan status akun"
            aria-label="Segarkan status akun"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/15 hover:bg-white/25 text-[#FFFBF5] flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Switcher Tab Masuk & Daftar Akun */}
        {!checkingStatus && (
          <div
            role="tablist"
            aria-label="Pilih Masuk atau Daftar Akun"
            className="px-6 pt-4 bg-[#FFFBF5] grid grid-cols-2 gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'LOGIN'}
              onClick={() => switchMode('LOGIN')}
              className={`min-h-[44px] px-3 rounded-xl font-display font-bold text-sm flex items-center justify-center gap-2 border-2 transition-all cursor-pointer ${
                mode === 'LOGIN'
                  ? 'bg-[#6F4E37] border-[#6F4E37] text-[#FFFBF5] shadow-sm'
                  : 'bg-[#FBF1E4] border-[#E5D1B8] text-[#5D4037] hover:bg-[#F5E6D3]'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>Masuk</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'REGISTER'}
              onClick={() => switchMode('REGISTER')}
              className={`min-h-[44px] px-3 rounded-xl font-display font-bold text-sm flex items-center justify-center gap-2 border-2 transition-all cursor-pointer ${
                mode === 'REGISTER'
                  ? 'bg-[#6F4E37] border-[#6F4E37] text-[#FFFBF5] shadow-sm'
                  : 'bg-[#FBF1E4] border-[#E5D1B8] text-[#5D4037] hover:bg-[#F5E6D3]'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>Daftar Akun</span>
            </button>
          </div>
        )}

        <div className="p-6 sm:p-7 pt-5">
          {checkingStatus ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-[#6F4E37]">
              <Loader2 className="w-7 h-7 animate-spin" />
              <p className="text-sm font-bold">Menyiapkan halaman login...</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F5E6D3] text-[#6F4E37] text-xs font-bold">
                  {isRegister ? (
                    needsSetup ? (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Database Kosong · Setup Owner Pertama</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Pendaftaran Akun Kasir Baru</span>
                      </>
                    )
                  ) : (
                    <>
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Login Owner, Manajer & Kasir</span>
                    </>
                  )}
                </div>

                <h2 className="font-display font-bold text-xl text-[#3E2723] pt-1">
                  {isRegister
                    ? needsSetup
                      ? 'Buat Akun Owner Pertama'
                      : 'Daftar Akun Kasir'
                    : 'Masuk ke Kasir UMKM Pro'}
                </h2>
                <p className="text-xs text-[#6D4C41] leading-relaxed">
                  {isRegister
                    ? needsSetup
                      ? 'Belum ada akun tersimpan. Tentukan akun Owner dan PIN Laporan Keuangan (4–8 digit) untuk memulai usaha Anda.'
                      : 'Akun baru otomatis terdaftar sebagai Kasir. Untuk peran Owner atau Manajer, masuk sebagai Owner lalu atur di menu Akun → Kelola Staf.'
                    : 'Masukkan username dan password akun kasir, manajer, atau owner untuk mulai bertugas.'}
                </p>
              </div>

              {infoMsg && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 text-xs font-bold text-[#92400E] space-y-2"
                >
                  <p>{infoMsg}</p>
                  <button
                    type="button"
                    onClick={() => switchMode('LOGIN')}
                    className="px-3 py-1.5 rounded-lg bg-[#6F4E37] text-white text-xs font-bold cursor-pointer"
                  >
                    Buka Tab Masuk
                  </button>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#FFEBEE] border border-[#E53935]/40 text-xs font-bold text-[#B71C1C]"
                >
                  {errorMsg}
                </div>
              )}

              <div>
                <label
                  htmlFor="login-username"
                  className="block text-xs font-bold text-[#3E2723] mb-1.5"
                >
                  Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={
                      isRegister
                        ? 'Contoh: owner atau kasir1 (min. 3 huruf)'
                        : 'Contoh: owner atau kasir1'
                    }
                    className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-white border border-[#D7C0A5] text-sm font-bold text-[#3E2723] placeholder:text-[#9A7B6A] focus:outline-none focus:ring-2 focus:ring-[#6F4E37]"
                  />
                </div>
              </div>

              {isRegister && (
                <div>
                  <label
                    htmlFor="setup-display-name"
                    className="block text-xs font-bold text-[#3E2723] mb-1.5"
                  >
                    Nama Tampilan (Muncul di Struk & Shift)
                  </label>
                  <input
                    id="setup-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={
                      needsSetup ? 'Contoh: Budi (Owner)' : 'Contoh: Sari (Kasir)'
                    }
                    className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-[#D7C0A5] text-sm font-bold text-[#3E2723] focus:outline-none focus:ring-2 focus:ring-[#6F4E37]"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-bold text-[#3E2723] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      isRegister ? 'Minimal 4 karakter' : 'Masukkan password...'
                    }
                    className="w-full min-h-[48px] pl-10 pr-12 rounded-xl bg-white border border-[#D7C0A5] text-sm font-bold text-[#3E2723] placeholder:text-[#9A7B6A] focus:outline-none focus:ring-2 focus:ring-[#6F4E37]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={
                      showPassword ? 'Sembunyikan password' : 'Lihat password'
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] rounded-lg text-[#6F4E37] hover:bg-[#F5E6D3] flex items-center justify-center cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {isRegister && (
                <>
                  <div>
                    <label
                      htmlFor="setup-confirm-password"
                      className="block text-xs font-bold text-[#3E2723] mb-1.5"
                    >
                      Ulangi Password
                    </label>
                    <input
                      id="setup-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ketik ulang password yang sama"
                      className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-[#D7C0A5] text-sm font-bold text-[#3E2723] focus:outline-none focus:ring-2 focus:ring-[#6F4E37]"
                    />
                  </div>

                  {needsSetup && (
                    <div className="p-3.5 rounded-2xl bg-[#FBF1E4] border border-[#E5D1B8]">
                      <label
                        htmlFor="setup-finance-pin"
                        className="flex items-center gap-1.5 text-xs font-bold text-[#6F4E37] mb-1.5"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>PIN Keamanan Laporan Keuangan (4–8 digit) *</span>
                      </label>
                      <input
                        id="setup-finance-pin"
                        type="text"
                        inputMode="numeric"
                        value={financePin}
                        onChange={(e) =>
                          setFinancePin(e.target.value.replace(/\D/g, '').slice(0, 8))
                        }
                        placeholder="Contoh: 123456"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D7C0A5] text-sm font-mono-num font-bold text-[#3E2723]"
                      />
                      <p className="text-[11px] text-[#6D4C41] mt-1">
                        Dipakai untuk membuka Laporan Laba/Rugi, Neraca, Audit Log, serta otorisasi Void/Refund.
                      </p>
                    </div>
                  )}
                </>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[52px] rounded-xl bg-[#4CAF50] hover:bg-[#43A047] disabled:bg-[#BDBDBD] text-white font-display font-extrabold text-base flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer mt-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : isRegister ? (
                  <>
                    <UserPlus className="w-5 h-5" />
                    <span>
                      {needsSetup
                        ? 'Buat Akun Owner & Masuk'
                        : 'Daftar Akun Kasir & Masuk'}
                    </span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-5 h-5" />
                    <span>Masuk ke Kasir</span>
                  </>
                )}
              </button>

              <div className="pt-1 text-center text-xs text-[#6D4C41]">
                {isRegister ? (
                  <>
                    Sudah punya akun?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('LOGIN')}
                      className="font-bold text-[#6F4E37] hover:underline cursor-pointer"
                    >
                      Masuk di sini
                    </button>
                  </>
                ) : (
                  <>
                    Belum punya akun?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('REGISTER')}
                      className="font-bold text-[#6F4E37] hover:underline cursor-pointer"
                    >
                      Daftar akun baru
                    </button>
                  </>
                )}
              </div>
            </form>
          )}
        </div>

        <div className="px-6 py-3 bg-[#F5E6D3]/60 border-t border-[#E5D1B8] flex items-center justify-between text-[11px] text-[#6D4C41]">
          <BrandLogo compact />
          <span className="font-semibold">
            Hak akses berbasis peran (Owner / Manajer / Kasir)
          </span>
        </div>
      </div>
    </div>
  );
};
