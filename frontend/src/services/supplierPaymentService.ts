import { INITIAL_SUPPLIER_PAYMENTS } from '../data/mockData';
import { generateLocalId, readLocal, writeLocal } from '../lib/localStore';
import { SupplierPayment } from '../types';

const KEY = 'supplier_payments';
const sequenceKey = KEY + '_sequence';
const maxSequence = (rows: SupplierPayment[]): number =>
  rows.reduce((max, row) => Math.max(max, Number(row.voucherNumber.split('-').pop()) || 0), 0);

export const supplierPaymentService = {
  getAll(): SupplierPayment[] {
    return readLocal<SupplierPayment[]>(KEY, INITIAL_SUPPLIER_PAYMENTS);
  },

  saveAll(rows: SupplierPayment[]): void {
    // Preserve the sequence even when the last record is deleted.
    writeLocal(sequenceKey, Math.max(readLocal<number>(sequenceKey, 0), maxSequence(this.getAll()), maxSequence(rows)));
    writeLocal(KEY, rows);
  },

  create(input: Omit<SupplierPayment, 'id' | 'voucherNumber' | 'createdAt'>): SupplierPayment {
    const rows = this.getAll();
    const nextNum = Math.max(readLocal<number>(sequenceKey, 0), maxSequence(rows)) + 1;
    const created: SupplierPayment = {
      ...input,
      id: generateLocalId('suppay'),
      voucherNumber: `SPV-${new Date().getFullYear()}-${String(nextNum).padStart(3, '0')}`,
      createdAt: new Date().toISOString(),
    };
    this.saveAll([created, ...rows]);
    return created;
  },

  update(id: string, patch: Partial<SupplierPayment>): SupplierPayment {
    const rows = this.getAll();
    const previous = rows.find(row => row.id === id);
    if (!previous) throw new Error('Record not found.');
    const updated: SupplierPayment = {
      ...previous, ...patch,
      id: previous.id,
      voucherNumber: previous.voucherNumber,
      createdAt: previous.createdAt,
    };
    this.saveAll(rows.map(row => row.id === id ? updated : row));
    return updated;
  },
};
