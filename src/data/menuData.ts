import { Customer, Order, Product, Promo } from '../types/pos';

/**
 * Katalog awal kosong agar pemilik usaha dapat mengisi produk, harga,
 * dan stok milik usahanya sendiri sebelum mulai berjualan.
 */
export const CAFE_MENU: Product[] = [];

export const SEED_CUSTOMERS: Customer[] = [];

export const SEED_PROMOS: Promo[] = [];

export function createSeedOrders(): Order[] {
  return [];
}
