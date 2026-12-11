import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  Shield,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { usePosStore } from '../../store/usePosStore';
import { AuthUser, UserRole } from '../../types/pos';
import {
  createUserAccount,
  deleteUserAccount,
  listAllUsers,
  resetAllDataOnServer,
  updateMyProfile,
  updateUserAccount,
} from '../../utils/authClient';
import { normalizeUserRole } from '../../utils/posLogic';
import { ConfirmDialog } from '../pos/ConfirmDialog';

interface AccountSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Modal Pengaturan Akun, PIN Laporan Keuangan, dan Kelola Staf (Owner, Manajer, Kasir).
 */
export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const currentUser = usePosStore((s) => s.currentUser);
  const authToken = usePosStore((s) => s.authToken);
  const setAuthSession = usePosStore((s) => s.setAuthSession);
  const logout = usePosStore((s) => s.logout);
  const pushToast = usePosStore((s) => s.pushToast);

  const [tab, setTab] = useState<'MY_ACCOUNT' | 'MANAGE_USERS'>('MY_ACCOUNT');

  const [myUsername, setMyUsername] = useState('');
  const [myDisplayName, setMyDisplayName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [newFinancePin, setNewFinancePin] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const [editingUser, setEditingUser] = useState<AuthUser | null>(null);
  const [showUserForm, setShowUserForm] = useState(false);
  const [formUsername, setFormUsername] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('KASIR');
  const [formPassword, setFormPassword] = useState('');
  const [formFinancePin, setFormFinancePin] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [savingUser, setSavingUser] = useState(false);

  const [confirmDeleteUser, setConfirmDeleteUser] = useState<AuthUser | null>(
    null
  );
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resettingAll, setResettingAll] = useState(false);

  const isOwner = normalizeUserRole(currentUser?.role) === 'OWNER';

  useEffect(() => {
    if (isOpen && currentUser) {
      setMyUsername(currentUser.username);
      setMyDisplayName(currentUser.displayName);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setNewFinancePin('');
      setShowUserForm(false);
      setEditingUser(null);
      setResetPasswordInput('');
      setShowResetConfirm(false);
      setTab('MY_ACCOUNT');
    }
  }, [isOpen, currentUser]);

  const fetchUsersList = async () => {
    if (!authToken || !isOwner) return;
    setLoadingUsers(true);
    try {
      const list = await listAllUsers(authToken);
      setUsers(list);
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Gagal memuat daftar akun.'
      );
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    if (isOpen && tab === 'MANAGE_USERS' && isOwner) {
      fetchUsersList();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, tab]);

  if (!isOpen || !currentUser || !authToken) return null;

  const myRole = normalizeUserRole(currentUser.role);

  const handleSaveMyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      pushToast(
        'error',
        'Masukkan password saat ini dulu untuk menyimpan perubahan.'
      );
      return;
    }
    if (newPassword && newPassword !== confirmNewPassword) {
      pushToast('error', 'Konfirmasi password baru belum cocok.');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await updateMyProfile(authToken, {
        currentPassword,
        username: myUsername.trim(),
        displayName: myDisplayName.trim(),
        newPassword: newPassword || undefined,
        newFinancePin: newFinancePin.trim() || undefined,
      });
      setAuthSession(res.token, res.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setNewFinancePin('');
      pushToast(
        'success',
        `Profil & keamanan akun "${res.user.username}" diperbarui!`
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Gagal mengubah akun.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const openCreateUser = () => {
    setEditingUser(null);
    setFormUsername('');
    setFormDisplayName('');
    setFormRole('KASIR');
    setFormPassword('');
    setFormFinancePin('');
    setFormActive(true);
    setShowUserForm(true);
  };

  const openEditUser = (u: AuthUser) => {
    setEditingUser(u);
    setFormUsername(u.username);
    setFormDisplayName(u.displayName);
    setFormRole(normalizeUserRole(u.role));
    setFormPassword('');
    setFormFinancePin('');
    setFormActive(u.isActive);
    setShowUserForm(true);
  };

  const handleSaveUserForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formUsername.trim()) {
      pushToast('error', 'Username wajib diisi.');
      return;
    }
    if (!editingUser && formPassword.length < 4) {
      pushToast('error', 'Password akun baru minimal 4 karakter.');
      return;
    }

    setSavingUser(true);
    try {
      if (editingUser) {
        const res = await updateUserAccount(authToken, editingUser.id, {
          username: formUsername.trim(),
          displayName: formDisplayName.trim() || formUsername.trim(),
          role: formRole,
          isActive: formActive,
          newPassword: formPassword || undefined,
          financePin: formFinancePin.trim() || undefined,
        });
        if (res.token && res.user.id === currentUser.id) {
          setAuthSession(res.token, res.user);
        }
        pushToast('success', `Akun "${res.user.username}" berhasil diubah!`);
      } else {
        const created = await createUserAccount(authToken, {
          username: formUsername.trim(),
          displayName: formDisplayName.trim() || formUsername.trim(),
          password: formPassword,
          role: formRole,
          financePin: formFinancePin.trim() || undefined,
        });
        pushToast('success', `Akun "${created.username}" (${created.role}) ditambahkan!`);
      }
      setShowUserForm(false);
      setEditingUser(null);
      await fetchUsersList();
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Gagal menyimpan data akun.'
      );
    } finally {
      setSavingUser(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!confirmDeleteUser) return;
    try {
      await deleteUserAccount(authToken, confirmDeleteUser.id);
      pushToast(
        'info',
        `Akun "${confirmDeleteUser.username}" telah dihapus.`
      );
      setConfirmDeleteUser(null);
      await fetchUsersList();
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Gagal menghapus akun.'
      );
    }
  };

  const handleConfirmResetAll = async () => {
    if (!resetPasswordInput.trim()) {
      pushToast('error', 'Masukkan password Owner untuk mengonfirmasi reset.');
      setShowResetConfirm(false);
      return;
    }
    setResettingAll(true);
    try {
      await resetAllDataOnServer(authToken, resetPasswordInput);
      try {
        localStorage.removeItem('kasir-umkm-pro-storage-v4');
      } catch {
        // Abaikan jika localStorage dibatasi
      }
      setShowResetConfirm(false);
      onClose();
      logout();
      pushToast(
        'info',
        'Semua akun dan database toko berhasil direset ke kondisi awal.'
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Gagal mereset database.'
      );
      setShowResetConfirm(false);
    } finally {
      setResettingAll(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#3E2723]/65 flex items-center justify-center p-2.5 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div className="bg-[#FFFBF5] border-2 border-[#E5D1B8] rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl animate-pop-in">
        <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#F5E6D3]/80 border-b border-[#E5D1B8] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#6F4E37] text-white flex items-center justify-center shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="account-modal-title"
                className="font-display font-bold text-base sm:text-lg text-[#3E2723] truncate"
              >
                Akun & Manajemen Hak Akses
              </h2>
              <p className="text-xs text-[#6D4C41] truncate">
                Masuk sebagai <strong>{currentUser.displayName}</strong> (@
                {currentUser.username} · {myRole})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan akun"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-[#E5D1B8] text-[#6F4E37] hover:bg-[#F5E6D3] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="shrink-0 px-4 sm:px-6 pt-3 bg-[#FFFBF5] border-b border-[#E5D1B8] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('MY_ACCOUNT')}
            className={`min-h-[42px] px-4 rounded-t-xl border-b-2 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'MY_ACCOUNT'
                ? 'border-[#6F4E37] text-[#6F4E37] bg-[#F5E6D3]/45'
                : 'border-transparent text-[#6D4C41] hover:text-[#3E2723]'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Akun & PIN Saya</span>
          </button>

          {isOwner && (
            <button
              type="button"
              onClick={() => setTab('MANAGE_USERS')}
              className={`min-h-[42px] px-4 rounded-t-xl border-b-2 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'MANAGE_USERS'
                  ? 'border-[#6F4E37] text-[#6F4E37] bg-[#F5E6D3]/45'
                  : 'border-transparent text-[#6D4C41] hover:text-[#3E2723]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Kelola Staf (Owner)</span>
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto warm-scroll p-4 sm:p-6 space-y-4">
          {tab === 'MY_ACCOUNT' ? (
            <form onSubmit={handleSaveMyProfile} className="space-y-4">
              {currentUser.isEnvAdmin ? (
                <div className="p-4 rounded-2xl bg-[#FBF1E4] border border-[#E5D1B8] text-xs text-[#5D4037] leading-relaxed">
                  Akun utama diatur dari Environment Server. Untuk membuat akun
                  Manajer atau Kasir, buka tab <strong>Kelola Staf (Owner)</strong>.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="my-username-input"
                        className="block text-xs font-bold text-[#3E2723] mb-1.5"
                      >
                        Username
                      </label>
                      <input
                        id="my-username-input"
                        type="text"
                        value={myUsername}
                        onChange={(e) => setMyUsername(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D7C0A5] text-sm font-bold text-[#3E2723]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="my-displayname-input"
                        className="block text-xs font-bold text-[#3E2723] mb-1.5"
                      >
                        Nama Tampilan (Struk & Shift)
                      </label>
                      <input
                        id="my-displayname-input"
                        type="text"
                        value={myDisplayName}
                        onChange={(e) => setMyDisplayName(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D7C0A5] text-sm font-bold text-[#3E2723]"
                      />
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#FBF1E4]/80 border border-[#E5D1B8] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#6F4E37]">
                        Ubah Password / PIN Keamanan (Opsional)
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowPasswords((v) => !v)}
                        className="text-xs font-bold text-[#6F4E37] inline-flex items-center gap-1 hover:underline cursor-pointer"
                      >
                        {showPasswords ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Sembunyikan</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>Lihat</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="my-new-password"
                          className="block text-xs font-bold text-[#3E2723] mb-1"
                        >
                          Password Baru
                        </label>
                        <input
                          id="my-new-password"
                          type={showPasswords ? 'text' : 'password'}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Min. 4 karakter"
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D7C0A5] text-sm text-[#3E2723]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="my-confirm-password"
                          className="block text-xs font-bold text-[#3E2723] mb-1"
                        >
                          Ulangi Password Baru
                        </label>
                        <input
                          id="my-confirm-password"
                          type={showPasswords ? 'text' : 'password'}
                          value={confirmNewPassword}
                          onChange={(e) =>
                            setConfirmNewPassword(e.target.value)
                          }
                          placeholder="Ketik ulang password"
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D7C0A5] text-sm text-[#3E2723]"
                        />
                      </div>
                    </div>

                    {(myRole === 'OWNER' || myRole === 'MANAGER') && (
                      <div>
                        <label
                          htmlFor="my-finance-pin"
                          className="flex items-center gap-1.5 text-xs font-bold text-[#3E2723] mb-1"
                        >
                          <Lock className="w-3.5 h-3.5 text-[#6F4E37]" />
                          <span>PIN Laporan Keuangan Baru (4–8 digit angka)</span>
                        </label>
                        <input
                          id="my-finance-pin"
                          type={showPasswords ? 'text' : 'password'}
                          inputMode="numeric"
                          value={newFinancePin}
                          onChange={(e) =>
                            setNewFinancePin(e.target.value.replace(/\D/g, '').slice(0, 8))
                          }
                          placeholder="Kosongkan jika tidak ingin ubah PIN"
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D7C0A5] text-sm font-mono-num text-[#3E2723]"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="my-current-password"
                      className="block text-xs font-bold text-[#3E2723] mb-1.5"
                    >
                      Password Saat Ini (Wajib untuk konfirmasi) *
                    </label>
                    <input
                      id="my-current-password"
                      type={showPasswords ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Masukkan password kamu saat ini..."
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-white border border-[#D7C0A5] text-sm font-bold text-[#3E2723]"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="min-h-[46px] px-5 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] disabled:bg-[#BDBDBD] text-white font-display font-bold text-sm inline-flex items-center gap-2 shadow-sm cursor-pointer"
                    >
                      {savingProfile ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                      <span>Simpan Perubahan Akun</span>
                    </button>
                  </div>
                </>
              )}
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#6D4C41]">
                  <strong>Owner</strong> akses penuh & Audit Log ·{' '}
                  <strong>Manajer</strong> laporan & otorisasi PIN ·{' '}
                  <strong>Kasir</strong> transaksi & shift.
                </p>
                {!showUserForm && (
                  <button
                    type="button"
                    onClick={openCreateUser}
                    className="min-h-[42px] px-4 rounded-xl bg-[#4CAF50] hover:bg-[#43A047] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Akun Staf</span>
                  </button>
                )}
              </div>

              {showUserForm && (
                <form
                  onSubmit={handleSaveUserForm}
                  className="p-4 rounded-2xl bg-[#FBF1E4] border-2 border-[#6F4E37]/40 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-sm text-[#3E2723]">
                      {editingUser
                        ? `Edit Akun: @${editingUser.username}`
                        : 'Tambah Akun Baru'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserForm(false);
                        setEditingUser(null);
                      }}
                      className="text-xs font-bold text-[#6D4C41] hover:underline cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="manage-username"
                        className="block text-xs font-bold text-[#3E2723] mb-1"
                      >
                        Username *
                      </label>
                      <input
                        id="manage-username"
                        type="text"
                        value={formUsername}
                        onChange={(e) => setFormUsername(e.target.value)}
                        placeholder="Contoh: kasir2 / manajer1"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm font-bold"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="manage-displayname"
                        className="block text-xs font-bold text-[#3E2723] mb-1"
                      >
                        Nama Staf
                      </label>
                      <input
                        id="manage-displayname"
                        type="text"
                        value={formDisplayName}
                        onChange={(e) => setFormDisplayName(e.target.value)}
                        placeholder="Contoh: Sinta (Manajer)"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="manage-role"
                        className="block text-xs font-bold text-[#3E2723] mb-1"
                      >
                        Peran (Least Privilege)
                      </label>
                      <select
                        id="manage-role"
                        value={formRole}
                        onChange={(e) =>
                          setFormRole(e.target.value as UserRole)
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm font-bold text-[#3E2723]"
                      >
                        <option value="KASIR">Kasir</option>
                        <option value="MANAGER">Manajer / Admin</option>
                        <option value="OWNER">Owner</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="manage-password"
                        className="block text-xs font-bold text-[#3E2723] mb-1"
                      >
                        {editingUser
                          ? 'Password Baru (Opsional)'
                          : 'Password *'}
                      </label>
                      <input
                        id="manage-password"
                        type="text"
                        value={formPassword}
                        onChange={(e) => setFormPassword(e.target.value)}
                        placeholder={
                          editingUser
                            ? 'Kosongkan jika tetap'
                            : 'Min. 4 karakter'
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="manage-finance-pin"
                        className="block text-xs font-bold text-[#3E2723] mb-1"
                      >
                        PIN Keuangan (4–8 digit)
                      </label>
                      <input
                        id="manage-finance-pin"
                        type="text"
                        inputMode="numeric"
                        value={formFinancePin}
                        onChange={(e) =>
                          setFormFinancePin(e.target.value.replace(/\D/g, '').slice(0, 8))
                        }
                        placeholder="Untuk Manajer/Owner"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#D7C0A5] text-sm font-mono-num"
                      />
                    </div>
                  </div>

                  {editingUser && (
                    <label className="flex items-center gap-2 text-xs font-bold text-[#3E2723] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formActive}
                        onChange={(e) => setFormActive(e.target.checked)}
                        className="w-4 h-4 accent-[#6F4E37]"
                      />
                      <span>Akun aktif (bisa dipakai untuk login)</span>
                    </label>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingUser}
                      className="min-h-[42px] px-5 rounded-xl bg-[#6F4E37] hover:bg-[#5A3E2B] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {savingUser ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                      <span>
                        {editingUser ? 'Simpan Perubahan' : 'Buat Akun'}
                      </span>
                    </button>
                  </div>
                </form>
              )}

              {loadingUsers ? (
                <div className="py-8 flex items-center justify-center gap-2 text-sm font-bold text-[#6F4E37]">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Memuat daftar akun...</span>
                </div>
              ) : users.length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#FBF1E4] border border-[#E5D1B8] text-center text-xs text-[#6D4C41]">
                  Belum ada akun staf tambahan.
                </div>
              ) : (
                <ul className="space-y-2">
                  {users.map((u) => {
                    const roleNorm = normalizeUserRole(u.role);
                    return (
                      <li
                        key={u.id}
                        className="p-3.5 rounded-2xl bg-white border border-[#E5D1B8] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-display font-bold text-sm text-[#3E2723]">
                              {u.displayName}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-[#F5E6D3] text-[11px] font-bold text-[#6F4E37] font-mono-num">
                              @{u.username}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 ${
                                roleNorm === 'OWNER'
                                  ? 'bg-[#6F4E37] text-white'
                                  : roleNorm === 'MANAGER'
                                    ? 'bg-[#D97706] text-white'
                                    : 'bg-[#A3B18A]/35 text-[#1E2A16]'
                              }`}
                            >
                              {roleNorm !== 'KASIR' && (
                                <Shield className="w-3 h-3" />
                              )}
                              {roleNorm}
                            </span>
                            {!u.isActive && (
                              <span className="px-2 py-0.5 rounded-md bg-[#FFEBEE] text-[10px] font-bold text-[#C62828]">
                                Nonaktif
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditUser(u)}
                            title={`Ubah akun ${u.username}`}
                            aria-label={`Edit akun ${u.username}`}
                            className="min-h-[38px] min-w-[38px] rounded-xl bg-[#FBF1E4] hover:bg-[#F5E6D3] text-[#6F4E37] flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {u.id !== currentUser.id && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUser(u)}
                              title={`Hapus akun ${u.username}`}
                              aria-label={`Hapus akun ${u.username}`}
                              className="min-h-[38px] min-w-[38px] rounded-xl bg-[#FFEBEE] hover:bg-[#FFCDD2] text-[#C62828] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Zona Reset Database Awal (Khusus Owner) */}
              <div className="mt-5 p-4 rounded-2xl bg-[#FFEBEE]/65 border border-[#E53935]/30 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#B71C1C]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Reset Database &amp; Hapus Semua Akun (Mulai Dari Awal)</span>
                </div>
                <p className="text-[11px] text-[#7F1D1D] leading-relaxed">
                  Menghapus seluruh akun staf/Owner, produk, riwayat transaksi, serta
                  pengaturan toko agar aplikasi kembali bersih seperti baru pertama kali
                  dibuka.
                </p>
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="password"
                    aria-label="Password Owner untuk Reset Database"
                    value={resetPasswordInput}
                    onChange={(e) => setResetPasswordInput(e.target.value)}
                    placeholder="Masukkan password Owner..."
                    className="flex-1 min-h-[42px] px-3 rounded-xl bg-white border border-[#E53935]/35 text-xs font-bold text-[#3E2723]"
                  />
                  <button
                    type="button"
                    disabled={resettingAll || !resetPasswordInput.trim()}
                    onClick={() => setShowResetConfirm(true)}
                    className="min-h-[42px] px-4 rounded-xl bg-[#C62828] hover:bg-[#B71C1C] disabled:bg-[#BDBDBD] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Semua Data</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#F5E6D3]/70 border-t border-[#E5D1B8] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              logout();
            }}
            className="min-h-[44px] px-4 rounded-xl bg-[#FFEBEE] hover:bg-[#FFCDD2] border border-[#E53935]/40 text-[#C62828] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar / Ganti Akun</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl bg-white border border-[#D7C0A5] hover:bg-[#F5E6D3] text-[#3E2723] font-bold text-xs sm:text-sm cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(confirmDeleteUser)}
        title="Hapus Akun Staf?"
        description={`Akun "${confirmDeleteUser?.displayName ?? ''}" (@${
          confirmDeleteUser?.username ?? ''
        }) tidak akan bisa login lagi setelah dihapus.`}
        confirmLabel="Ya, Hapus Akun"
        variant="danger"
        onCancel={() => setConfirmDeleteUser(null)}
        onConfirm={handleConfirmDeleteUser}
      />

      <ConfirmDialog
        isOpen={showResetConfirm}
        title="Reset Seluruh Database & Akun?"
        description="Semua akun, menu produk, transaksi, pelanggan, dan pengaturan akan dihapus permanen agar aplikasi kembali ke halaman pendaftaran Owner pertama."
        confirmLabel="Ya, Hapus Semua & Reset"
        variant="danger"
        onCancel={() => setShowResetConfirm(false)}
        onConfirm={handleConfirmResetAll}
      />
    </div>
  );
};
