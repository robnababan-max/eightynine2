import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

/**
 * Menampilkan pemberitahuan ramah hanya saat perangkat kehilangan koneksi internet.
 */
export const OfflineIndicator: React.FC = () => {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);

    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      className="no-print bg-[#D97706] text-white px-3 py-1.5 text-xs font-bold flex items-center justify-center gap-2 shrink-0"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>
        Mode Offline aktif — transaksi kasir tetap disimpan lokal & akan tersinkron saat internet kembali.
      </span>
    </div>
  );
};
