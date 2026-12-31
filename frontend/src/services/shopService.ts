import { INITIAL_SHOPS } from '../data/mockData';
import { generateLocalId, readLocal, writeLocal } from '../lib/localStore';
import { Shop } from '../types';

const KEY = 'shops';

export const shopService = {
  getAll(): Shop[] {
    return readLocal<Shop[]>(KEY, INITIAL_SHOPS);
  },

  saveAll(shops: Shop[]): void {
    writeLocal(KEY, shops);
  },

  create(input: Omit<Shop, 'id' | 'createdAt' | 'currentOutstandingBalance' | 'totalPurchases' | 'totalPayments'>): Shop {
    const shops = this.getAll();
    const now = new Date().toISOString();
    const opening = Number(input.openingOutstandingBalance || 0);
    const created: Shop = {
      ...input,
      id: generateLocalId('shop'),
      openingOutstandingBalance: opening,
      currentOutstandingBalance: opening,
      totalPurchases: opening,
      totalPayments: 0,
      createdAt: now,
      updatedAt: now,
    };
    const updated = [created, ...shops];
    this.saveAll(updated);
    return created;
  },

  update(id: string, patch: Partial<Shop>): Shop {
    const shops = this.getAll();
    const idx = shops.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error('Registered shop not found.');
    const updatedShop: Shop = {
      ...shops[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    const updated = [...shops];
    updated[idx] = updatedShop;
    this.saveAll(updated);
    return updatedShop;
  },
};
