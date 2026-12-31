import { INITIAL_SHOP_PAYMENTS } from '../data/mockData';
import { generateLocalId, readLocal, writeLocal } from '../lib/localStore';
import { ShopPayment } from '../types';

const KEY = 'shop_payments';
const sequenceKey = KEY + '_sequence';
const maxSequence = (rows: ShopPayment[]): number =>
  rows.reduce((max, row) => Math.max(max, Number(row.receiptNumber.split('-').pop()) || 0), 0);

export const shopPaymentService = {
  getAll(): ShopPayment[] {
    return readLocal<ShopPayment[]>(KEY, INITIAL_SHOP_PAYMENTS);
  },

  saveAll(rows: ShopPayment[]): void {
    // Preserve the sequence even when the last record is deleted.
    writeLocal(sequenceKey, Math.max(readLocal<number>(sequenceKey, 0), maxSequence(this.getAll()), maxSequence(rows)));
    writeLocal(KEY, rows);
  },

  create(input: Omit<ShopPayment, 'id' | 'receiptNumber' | 'createdAt'>): ShopPayment {
    const rows = this.getAll();
    const nextNum = Math.max(readLocal<number>(sequenceKey, 0), maxSequence(rows)) + 1;
    const created: ShopPayment = {
      ...input,
      id: generateLocalId('spay'),
      receiptNumber: `SPR-${new Date().getFullYear()}-${String(nextNum).padStart(3, '0')}`,
      createdAt: new Date().toISOString(),
    };
    this.saveAll([created, ...rows]);
    return created;
  },

  update(id: string, patch: Partial<ShopPayment>): ShopPayment {
    const rows = this.getAll();
    const previous = rows.find(row => row.id === id);
    if (!previous) throw new Error('Record not found.');
    const updated: ShopPayment = {
      ...previous, ...patch,
      id: previous.id,
      receiptNumber: previous.receiptNumber,
      createdAt: previous.createdAt,
    };
    this.saveAll(rows.map(row => row.id === id ? updated : row));
    return updated;
  },
};
