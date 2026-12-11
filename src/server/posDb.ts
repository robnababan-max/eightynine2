import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AdjustmentJournalEntry,
  AuditLogEntry,
  CashDrawerEntry,
  Customer,
  Order,
  Product,
  Promo,
  ReportVersion,
  ShiftRecord,
  StockMovement,
  StoreSettings,
} from '../types/pos.ts';
import {
  CAFE_MENU,
  createSeedOrders,
  SEED_CUSTOMERS,
  SEED_PROMOS,
} from '../data/menuData.ts';
import { DEFAULT_STORE_SETTINGS } from '../utils/posLogic.ts';

export interface SharedPosSnapshot {
  syncVersion: number;
  updatedAt: string;
  storeSettings: StoreSettings;
  menuItems: Product[];
  stockMovements: StockMovement[];
  orders: Order[];
  heldOrders: Order[];
  customers: Customer[];
  promos: Promo[];
  activeShift: ShiftRecord | null;
  shiftHistory: ShiftRecord[];
  cashEntries: CashDrawerEntry[];
  adjustmentJournals: AdjustmentJournalEntry[];
  reportVersions: ReportVersion[];
  auditLogs: AuditLogEntry[];
  orderSequence: number;
  invoiceSequence: number;
  invoiceMonthKey: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const POS_STATE_FILE = path.resolve(DATA_DIR, 'pos-state.json');

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function createInitialPosSnapshot(): SharedPosSnapshot {
  const now = new Date().toISOString();
  const initialMenu = CAFE_MENU.map((m) => ({
    ...m,
    isAvailable: m.isAvailable ?? true,
  }));

  return {
    syncVersion: 1,
    updatedAt: now,
    storeSettings: { ...DEFAULT_STORE_SETTINGS },
    menuItems: initialMenu,
    stockMovements: [],
    orders: createSeedOrders(),
    heldOrders: [],
    customers: SEED_CUSTOMERS,
    promos: SEED_PROMOS,
    activeShift: null,
    shiftHistory: [],
    cashEntries: [],
    adjustmentJournals: [],
    reportVersions: [],
    auditLogs: [],
    orderSequence: 1,
    invoiceSequence: 1,
    invoiceMonthKey: getCurrentMonthKey(),
  };
}

export function readPosState(): SharedPosSnapshot {
  try {
    if (!fs.existsSync(POS_STATE_FILE)) {
      const init = createInitialPosSnapshot();
      writePosState(init);
      return init;
    }
    const raw = fs.readFileSync(POS_STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SharedPosSnapshot>;
    const fallback = createInitialPosSnapshot();
    return {
      ...fallback,
      ...parsed,
      menuItems: Array.isArray(parsed.menuItems) ? parsed.menuItems : fallback.menuItems,
      orders: Array.isArray(parsed.orders) ? parsed.orders : fallback.orders,
      heldOrders: Array.isArray(parsed.heldOrders) ? parsed.heldOrders : [],
      customers: Array.isArray(parsed.customers) ? parsed.customers : fallback.customers,
      promos: Array.isArray(parsed.promos) ? parsed.promos : fallback.promos,
      stockMovements: Array.isArray(parsed.stockMovements) ? parsed.stockMovements : [],
      shiftHistory: Array.isArray(parsed.shiftHistory) ? parsed.shiftHistory : [],
      cashEntries: Array.isArray(parsed.cashEntries) ? parsed.cashEntries : [],
      adjustmentJournals: Array.isArray(parsed.adjustmentJournals)
        ? parsed.adjustmentJournals
        : [],
      reportVersions: Array.isArray(parsed.reportVersions)
        ? parsed.reportVersions
        : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  } catch {
    return createInitialPosSnapshot();
  }
}

export function writePosState(snapshot: SharedPosSnapshot): SharedPosSnapshot {
  if (!POS_STATE_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid POS state path');
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempFile = path.resolve(DATA_DIR, `pos-state.${Date.now()}.tmp`);
  fs.writeFileSync(tempFile, JSON.stringify(snapshot, null, 2), 'utf8');
  fs.renameSync(tempFile, POS_STATE_FILE);
  return snapshot;
}

export function clearPosState(): void {
  if (!POS_STATE_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid POS state path');
  }
  if (fs.existsSync(POS_STATE_FILE)) {
    fs.unlinkSync(POS_STATE_FILE);
  }
}

export function appendAuditLog(params: {
  userId: string;
  userName: string;
  userRole: string;
  action: string;
  tableName: string;
  recordId: string;
  oldValue?: string;
  newValue?: string;
  ip?: string;
  userAgent?: string;
}): AuditLogEntry {
  const current = readPosState();
  const entry: AuditLogEntry = {
    id: `aud-${crypto.randomUUID()}`,
    userId: params.userId,
    userName: params.userName,
    userRole: params.userRole,
    action: params.action,
    tableName: params.tableName,
    recordId: params.recordId,
    oldValue: params.oldValue,
    newValue: params.newValue,
    ip: params.ip,
    userAgent: params.userAgent,
    createdAt: new Date().toISOString(),
  };

  const next: SharedPosSnapshot = {
    ...current,
    syncVersion: current.syncVersion + 1,
    updatedAt: entry.createdAt,
    auditLogs: [entry, ...current.auditLogs].slice(0, 500),
  };
  writePosState(next);
  return entry;
}
