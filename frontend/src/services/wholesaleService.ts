import { INITIAL_WHOLESALE_ORDERS } from '../data/mockData';
import { generateLocalId, readLocal, writeLocal } from '../lib/localStore';
import { WholesaleOrder } from '../types';

const KEY = 'wholesale_orders';
const sequenceKey = KEY + '_sequence';
const maxSequence = (rows: WholesaleOrder[]): number =>
  rows.reduce((max, row) => Math.max(max, Number(row.invoiceNumber.split('-').pop()) || 0), 0);

export const wholesaleService = {
  getAll(): WholesaleOrder[] {
    return readLocal<WholesaleOrder[]>(KEY, INITIAL_WHOLESALE_ORDERS);
  },

  saveAll(rows: WholesaleOrder[]): void {
    // Preserve the sequence even when the last record is deleted.
    writeLocal(sequenceKey, Math.max(readLocal<number>(sequenceKey, 0), maxSequence(this.getAll()), maxSequence(rows)));
    writeLocal(KEY, rows);
  },

  create(input: Omit<WholesaleOrder, 'id' | 'invoiceNumber' | 'createdAt'>): WholesaleOrder {
    const rows = this.getAll();
    const nextNum = Math.max(readLocal<number>(sequenceKey, 0), maxSequence(rows)) + 1;
    const created: WholesaleOrder = {
      ...input,
      id: generateLocalId('ws'),
      invoiceNumber: `WS-${new Date().getFullYear()}-${String(nextNum).padStart(3, '0')}`,
      createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    };
    this.saveAll([created, ...rows]);
    return created;
  },

  update(id: string, patch: Partial<WholesaleOrder>): WholesaleOrder {
    const rows = this.getAll();
    const previous = rows.find(row => row.id === id);
    if (!previous) throw new Error('Record not found.');
    const updated: WholesaleOrder = {
      ...previous, ...patch,
      id: previous.id,
      invoiceNumber: previous.invoiceNumber,
      createdAt: previous.createdAt,
    updatedAt: new Date().toISOString(),
    };
    this.saveAll(rows.map(row => row.id === id ? updated : row));
    return updated;
  },
};
