-- =============================================================================
-- KASIR UMKM PRO — SKEMA POSTGRESQL + RLS LEAST PRIVILEGE + REALTIME + SEED
-- Kompatibel dengan Supabase Free Tier
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. USERS (Profil & Peran + Hash PIN Keamanan Laporan)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('OWNER', 'MANAGER', 'KASIR')) DEFAULT 'KASIR',
  pin_hash TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. STORES (Multi-toko / Outlet UMKM)
CREATE TABLE IF NOT EXISTS public.stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  address TEXT,
  phone TEXT,
  tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Relasi staf ke toko untuk isolasi RLS
CREATE TABLE IF NOT EXISTS public.store_members (
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  PRIMARY KEY (store_id, user_id)
);

-- 3. PRODUCTS (Katalog Produk + SKU/Barcode + Harga Beli/Jual)
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sku TEXT NOT NULL,
  buy_price NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (buy_price >= 0),
  sell_price NUMERIC(14,2) NOT NULL CHECK (sell_price >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  min_stock_alert INTEGER NOT NULL DEFAULT 5,
  category TEXT NOT NULL DEFAULT 'Umum',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (store_id, sku)
);

-- 4. STOCK MOVEMENTS (Batch FIFO untuk akurasi HPP & riwayat penyesuaian stok)
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  qty INTEGER NOT NULL,
  qty_remaining INTEGER NOT NULL DEFAULT 0,
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  type TEXT NOT NULL CHECK (type IN ('IN', 'OUT', 'ADJUSTMENT', 'REFUND')),
  reason TEXT,
  batch_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_id UUID REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. CUSTOMERS (Database Membership & Poin Loyalitas)
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
  total_spent NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (store_id, phone)
);

-- 6. PROMOS (Diskon Persen/Nominal, Buy 1 Get 1, Purchase With Purchase, Berbasis Jam/Hari)
CREATE TABLE IF NOT EXISTS public.promos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('PERCENT', 'NOMINAL', 'BOGO', 'PWP')),
  value NUMERIC(14,2) NOT NULL DEFAULT 0,
  buy_product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  reward_product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  min_spend NUMERIC(14,2) DEFAULT 0,
  active_days INTEGER[] DEFAULT ARRAY[0,1,2,3,4,5,6],
  start_time TIME,
  end_time TIME,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. TRANSACTIONS (Transaksi Kasir + Split Bill + HPP FIFO + Refund)
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  invoice_no TEXT NOT NULL,
  cashier_id UUID NOT NULL REFERENCES public.users(id),
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  subtotal NUMERIC(14,2) NOT NULL,
  discount NUMERIC(14,2) NOT NULL DEFAULT 0,
  tax NUMERIC(14,2) NOT NULL DEFAULT 0,
  total NUMERIC(14,2) NOT NULL,
  total_hpp NUMERIC(14,2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('CASH', 'QRIS', 'DEBIT', 'TRANSFER', 'VOUCHER', 'SPLIT')),
  payment_splits JSONB,
  paid_amount NUMERIC(14,2) NOT NULL,
  change NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('HOLD', 'COMPLETED', 'VOID', 'REFUNDED')) DEFAULT 'COMPLETED',
  void_reason TEXT,
  authorized_by UUID REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (store_id, invoice_no)
);

-- 8. TRANSACTION ITEMS
CREATE TABLE IF NOT EXISTS public.transaction_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id),
  qty INTEGER NOT NULL CHECK (qty > 0),
  price NUMERIC(14,2) NOT NULL,
  unit_cost_fifo NUMERIC(14,2) NOT NULL DEFAULT 0,
  subtotal NUMERIC(14,2) NOT NULL
);

-- 9. AUDIT LOG (Immutable: Tidak dapat dihapus/diubah oleh Kasir/Manajer)
CREATE TABLE IF NOT EXISTS public.audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID REFERENCES public.stores(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id),
  action TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_id TEXT,
  old_value JSONB,
  new_value JSONB,
  ip TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. REPORT VERSIONS (Versioning Laporan Keuangan Read-Only)
CREATE TABLE IF NOT EXISTS public.report_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  report_type TEXT NOT NULL CHECK (report_type IN ('LABA_RUGI', 'NERACA', 'ARUS_KAS', 'REKAP_OMZET')),
  version INTEGER NOT NULL DEFAULT 1,
  snapshot_json JSONB NOT NULL,
  note TEXT,
  created_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- REALTIME PUBLICATION & REPLICA IDENTITY FULL
-- =============================================================================
ALTER TABLE public.transactions REPLICA IDENTITY FULL;
ALTER TABLE public.stock_movements REPLICA IDENTITY FULL;
ALTER TABLE public.products REPLICA IDENTITY FULL;

ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.stock_movements;
ALTER PUBLICATION supabase_realtime ADD TABLE public.products;

-- =============================================================================
-- HELPER FUNCTIONS UNTUK RLS LEAST PRIVILEGE
-- =============================================================================
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT AS $$
  SELECT role FROM public.users WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.user_in_store(target_store UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.stores s WHERE s.id = target_store AND s.owner_id = auth.uid()
  ) OR EXISTS (
    SELECT 1 FROM public.store_members sm WHERE sm.store_id = target_store AND sm.user_id = auth.uid()
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- =============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_versions ENABLE ROW LEVEL SECURITY;

-- USERS: lihat profil sendiri atau Owner melihat semua staf
CREATE POLICY "users_select_self_or_owner" ON public.users
  FOR SELECT USING (id = auth.uid() OR public.current_user_role() = 'OWNER');
CREATE POLICY "users_owner_manage" ON public.users
  FOR ALL USING (public.current_user_role() = 'OWNER');

-- STORES: anggota toko dapat membaca info toko; hanya Owner yang ubah
CREATE POLICY "stores_member_select" ON public.stores
  FOR SELECT USING (public.user_in_store(id));
CREATE POLICY "stores_owner_write" ON public.stores
  FOR ALL USING (owner_id = auth.uid());

-- PRODUCTS: Kasir hanya SELECT; Manajer & Owner bisa INSERT/UPDATE; Owner bisa DELETE
CREATE POLICY "products_select_member" ON public.products
  FOR SELECT USING (public.user_in_store(store_id));
CREATE POLICY "products_manager_owner_insert" ON public.products
  FOR INSERT WITH CHECK (
    public.user_in_store(store_id) AND public.current_user_role() IN ('OWNER', 'MANAGER')
  );
CREATE POLICY "products_manager_owner_update" ON public.products
  FOR UPDATE USING (
    public.user_in_store(store_id) AND public.current_user_role() IN ('OWNER', 'MANAGER')
  );
CREATE POLICY "products_owner_delete" ON public.products
  FOR DELETE USING (
    public.user_in_store(store_id) AND public.current_user_role() = 'OWNER'
  );

-- STOCK MOVEMENTS: Kasir boleh SELECT & INSERT 'OUT' saat transaksi; Manajer/Owner full stok
CREATE POLICY "stock_select_member" ON public.stock_movements
  FOR SELECT USING (public.user_in_store(store_id));
CREATE POLICY "stock_insert_kasir_out_or_manager" ON public.stock_movements
  FOR INSERT WITH CHECK (
    public.user_in_store(store_id) AND (
      public.current_user_role() IN ('OWNER', 'MANAGER')
      OR (public.current_user_role() = 'KASIR' AND type = 'OUT')
    )
  );

-- TRANSACTIONS: Kasir boleh SELECT transaksi sendiri & INSERT transaksi baru; Manajer/Owner lihat semua
CREATE POLICY "tx_select_member" ON public.transactions
  FOR SELECT USING (
    public.user_in_store(store_id) AND (
      public.current_user_role() IN ('OWNER', 'MANAGER')
      OR cashier_id = auth.uid()
    )
  );
CREATE POLICY "tx_insert_cashier" ON public.transactions
  FOR INSERT WITH CHECK (
    public.user_in_store(store_id) AND cashier_id = auth.uid()
  );
CREATE POLICY "tx_update_manager_owner_only" ON public.transactions
  FOR UPDATE USING (
    public.user_in_store(store_id) AND public.current_user_role() IN ('OWNER', 'MANAGER')
  );

-- TRANSACTION ITEMS
CREATE POLICY "tx_items_select" ON public.transaction_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.transactions t
      WHERE t.id = transaction_id AND public.user_in_store(t.store_id)
    )
  );
CREATE POLICY "tx_items_insert" ON public.transaction_items
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.transactions t
      WHERE t.id = transaction_id AND public.user_in_store(t.store_id)
    )
  );

-- CUSTOMERS & PROMOS
CREATE POLICY "customers_member_rw" ON public.customers
  FOR ALL USING (public.user_in_store(store_id));
CREATE POLICY "promos_member_select" ON public.promos
  FOR SELECT USING (public.user_in_store(store_id));
CREATE POLICY "promos_manager_owner_write" ON public.promos
  FOR ALL USING (
    public.user_in_store(store_id) AND public.current_user_role() IN ('OWNER', 'MANAGER')
  );

-- AUDIT LOG: Semua user terautentikasi boleh INSERT log; HANYA OWNER yang boleh SELECT; TIDAK ADA DELETE
CREATE POLICY "audit_insert_authenticated" ON public.audit_log
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "audit_select_owner_only" ON public.audit_log
  FOR SELECT USING (public.current_user_role() = 'OWNER');

-- REPORT VERSIONS: Hanya Owner & Manager yang boleh melihat/membuat snapshot versi laporan (Read-Only)
CREATE POLICY "report_versions_select_priv" ON public.report_versions
  FOR SELECT USING (
    public.user_in_store(store_id) AND public.current_user_role() IN ('OWNER', 'MANAGER')
  );
CREATE POLICY "report_versions_insert_priv" ON public.report_versions
  FOR INSERT WITH CHECK (
    public.user_in_store(store_id) AND public.current_user_role() IN ('OWNER', 'MANAGER')
  );

-- =============================================================================
-- SEED DATA CONTOH (Jalankan setelah membuat user Owner di Supabase Auth)
-- =============================================================================
-- Contoh insert produk & pelanggan setelah memiliki store_id:
-- INSERT INTO public.products (store_id, name, sku, buy_price, sell_price, stock, category) VALUES
--   ('00000000-0000-0000-0000-000000000001', 'Kopi Susu Gula Aren', 'SKU-8901', 9500, 24000, 40, 'Coffee'),
--   ('00000000-0000-0000-0000-000000000001', 'Beras Premium 5kg', '899100100001', 64000, 74000, 25, 'Sembako'),
--   ('00000000-0000-0000-0000-000000000001', 'Minyak Goreng 1L', '899100100002', 14500, 17500, 36, 'Sembako');
