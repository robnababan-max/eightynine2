import { useEffect, useState } from 'react';
import { usePosStore } from '../store/usePosStore';
import { fetchSharedPosState } from '../utils/authClient';
import type { SharedPosSnapshot } from '../server/posDb';

export type SyncStatus = 'connecting' | 'connected' | 'offline';

/**
 * Hook sinkronisasi real-time antar HP / Tablet / Desktop menggunakan SSE (/api/sync/stream)
 * dengan pemulihan otomatis saat jaringan kembali online.
 */
export function usePosRealtimeSync(): SyncStatus {
  const authToken = usePosStore((s) => s.authToken);
  const clientId = usePosStore((s) => s.clientId);
  const syncFromServerSnapshot = usePosStore((s) => s.syncFromServerSnapshot);
  const [status, setStatus] = useState<SyncStatus>('connecting');

  useEffect(() => {
    if (!authToken) {
      setStatus('offline');
      return;
    }

    let cancelled = false;
    let eventSource: EventSource | null = null;

    // Tarik state terbaru dari server saat masuk / reconnect
    fetchSharedPosState(authToken)
      .then((res) => {
        if (!cancelled && res.snapshot) {
          syncFromServerSnapshot(res.snapshot);
        }
      })
      .catch(() => {
        if (!cancelled) setStatus('offline');
      });

    try {
      const url = `/api/sync/stream?token=${encodeURIComponent(authToken)}`;
      eventSource = new EventSource(url);

      eventSource.addEventListener('pos_init', () => {
        if (!cancelled) setStatus('connected');
      });

      eventSource.addEventListener('pos_update', (evt) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse((evt as MessageEvent).data) as {
            sourceClientId?: string;
            snapshot?: SharedPosSnapshot;
          };
          if (
            payload.snapshot &&
            payload.sourceClientId !== clientId
          ) {
            syncFromServerSnapshot(payload.snapshot);
          }
        } catch {
          // Abaikan payload malformed
        }
      });

      eventSource.onerror = () => {
        if (!cancelled) {
          setStatus(navigator.onLine ? 'connecting' : 'offline');
        }
      };
    } catch {
      setStatus('offline');
    }

    return () => {
      cancelled = true;
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [authToken, clientId, syncFromServerSnapshot]);

  return status;
}
