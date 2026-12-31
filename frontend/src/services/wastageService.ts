import { INITIAL_WASTAGE } from '../data/mockData';
import { generateLocalId, readLocal, writeLocal } from '../lib/localStore';
import { StockWastage } from '../types';

const KEY = 'stock_wastage';

export const wastageService = {
  getAll(): StockWastage[] {
    return readLocal<StockWastage[]>(KEY, INITIAL_WASTAGE);
  },

  saveAll(records: StockWastage[]): void {
    writeLocal(KEY, records);
  },

  create(input: Omit<StockWastage, 'id' | 'createdAt'>): StockWastage {
    const records = this.getAll();
    const created: StockWastage = {
      ...input,
      id: generateLocalId('wst'),
      createdAt: new Date().toISOString(),
    };
    const updated = [created, ...records];
    this.saveAll(updated);
    return created;
  },
};
