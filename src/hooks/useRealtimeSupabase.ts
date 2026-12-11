import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export interface RealtimeTransactionRow {
  id: string;
  store_id: string;
  invoice_no: string;
  total: number;
  status: string;
  payment_method: string;
  created_at: string;
  [key: string]: unknown;
}

/**
 * Hook Real-time Supabase untuk tabel `transactions`
 * Memfilter data berdasarkan `store_id` dan membersihkan channel saat unmount.
 */
export function useRealtimeTransactions(storeId: string) {
  const [transactions, setTransactions] = useState<RealtimeTransactionRow[]>([]);

  useEffect(() => {
    const client = supabase;
    if (!client || !storeId) return;

    client
      .from('transactions')
      .select('*')
      .eq('store_id', storeId)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => setTransactions((data as RealtimeTransactionRow[]) ?? []));

    const channel = client
      .channel(`transactions-${storeId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'transactions',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setTransactions((prev) => [payload.new as RealtimeTransactionRow, ...prev]);
          }
          if (payload.eventType === 'UPDATE') {
            setTransactions((prev) =>
              prev.map((t) =>
                t.id === (payload.new as RealtimeTransactionRow).id
                  ? (payload.new as RealtimeTransactionRow)
                  : t
              )
            );
          }
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [storeId]);

  return transactions;
}

/**
 * Hook Real-time Supabase untuk tabel `products` & `stock_movements`
 */
export function useRealtimeInventory(
  storeId: string,
  onSyncCallback?: () => void
) {
  useEffect(() => {
    const client = supabase;
    if (!client || !storeId) return;

    const channel = client
      .channel(`inventory-${storeId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'products',
          filter: `store_id=eq.${storeId}`,
        },
        () => {
          onSyncCallback?.();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'stock_movements',
          filter: `store_id=eq.${storeId}`,
        },
        () => {
          onSyncCallback?.();
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [storeId, onSyncCallback]);
}
