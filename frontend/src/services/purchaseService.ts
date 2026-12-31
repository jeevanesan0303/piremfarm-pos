import { INITIAL_PURCHASES } from '../data/mockData';
import { generateLocalId, readLocal, writeLocal } from '../lib/localStore';
import { SupplierPurchase } from '../types';

const KEY = 'supplier_purchases';
const sequenceKey = KEY + '_sequence';
const maxSequence = (rows: SupplierPurchase[]): number =>
  rows.reduce((max, row) => Math.max(max, Number(row.purchaseInvoiceNumber.split('-').pop()) || 0), 0);

export const purchaseService = {
  getAll(): SupplierPurchase[] {
    return readLocal<SupplierPurchase[]>(KEY, INITIAL_PURCHASES);
  },

  saveAll(rows: SupplierPurchase[]): void {
    // Preserve the sequence even when the last record is deleted.
    writeLocal(sequenceKey, Math.max(readLocal<number>(sequenceKey, 0), maxSequence(this.getAll()), maxSequence(rows)));
    writeLocal(KEY, rows);
  },

  create(input: Omit<SupplierPurchase, 'id' | 'purchaseInvoiceNumber' | 'createdAt'>): SupplierPurchase {
    const rows = this.getAll();
    const nextNum = Math.max(readLocal<number>(sequenceKey, 0), maxSequence(rows)) + 1;
    const created: SupplierPurchase = {
      ...input,
      id: generateLocalId('pur'),
      purchaseInvoiceNumber: `PUR-${new Date().getFullYear()}-${String(nextNum).padStart(3, '0')}`,
      createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    };
    this.saveAll([created, ...rows]);
    return created;
  },

  update(id: string, patch: Partial<SupplierPurchase>): SupplierPurchase {
    const rows = this.getAll();
    const previous = rows.find(row => row.id === id);
    if (!previous) throw new Error('Record not found.');
    const updated: SupplierPurchase = {
      ...previous, ...patch,
      id: previous.id,
      purchaseInvoiceNumber: previous.purchaseInvoiceNumber,
      createdAt: previous.createdAt,
    updatedAt: new Date().toISOString(),
    };
    this.saveAll(rows.map(row => row.id === id ? updated : row));
    return updated;
  },
};
