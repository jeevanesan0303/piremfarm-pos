import { INITIAL_CATEGORIES, INITIAL_PRODUCTS } from '../data/mockData';
import { generateLocalId, readLocal, writeLocal } from '../lib/localStore';
import {
  Category,
  Product,
  ProductUnitConversion,
  SellingUnit,
} from '../types';

const KEY = 'products';
const CAT_KEY = 'categories';

export interface ProductCreateInput {
  name: string;
  categoryId: string;
  description: string;
  price: number;
  wholesalePrice?: number;
  purchasePrice?: number;
  stock?: number;
  lowStockAlert?: number;
  image: string;
  barcode?: string;
  sku?: string;
  tax?: number;
  unit?: SellingUnit;
  supplier?: string;
  preferredSupplierId?: string;
  expiryTracking?: boolean;
  expiryDate?: string;
  allowedSellingUnits?: SellingUnit[];
  unitConversions?: ProductUnitConversion[];
  linkedStockProductId?: string;
  status?: Product['status'];
  isStockItem?: boolean;
}

export interface ProductUpdateInput extends Partial<ProductCreateInput> {}

const loadAll = (): Product[] => readLocal<Product[]>(KEY, INITIAL_PRODUCTS);

const resolveCategoryName = (categoryIdOrName: string): string => {
  const categories = readLocal<Category[]>(CAT_KEY, INITIAL_CATEGORIES);
  const match = categories.find(
    (c) =>
      c.id === categoryIdOrName ||
      c.name.toLowerCase() === categoryIdOrName.toLowerCase(),
  );
  return match ? match.name : categoryIdOrName || 'Whole Chicken';
};

export const productService = {
  async getAll(): Promise<Product[]> {
    return loadAll();
  },

  async getById(id: string): Promise<Product> {
    const found = loadAll().find((p) => p.id === id);
    if (!found) throw new Error('Product not found.');
    return found;
  },

  async create(input: ProductCreateInput): Promise<Product> {
    const items = loadAll();
    const now = new Date().toISOString();
    const baseUnit: SellingUnit = input.unit || 'kg';
    const created: Product = {
      id: generateLocalId('prod'),
      name: input.name.trim(),
      category: resolveCategoryName(input.categoryId),
      categoryId: input.categoryId,
      price: Number(input.price),
      wholesalePrice: Number(input.wholesalePrice ?? input.price),
      purchasePrice: Number(input.purchasePrice ?? 0),
      stock: Number(input.stock ?? 0),
      reservedStock: 0,
      lowStockAlert: Number(input.lowStockAlert ?? 10),
      image: input.image || '',
      barcode: input.barcode?.trim() || '',
      sku: input.sku?.trim() || '',
      description: input.description.trim(),
      tax: Number(input.tax ?? 0),
      supplier: input.supplier?.trim(),
      preferredSupplierId: input.preferredSupplierId,
      unit: baseUnit,
      allowedSellingUnits: input.allowedSellingUnits ?? [baseUnit],
      unitConversions: input.unitConversions,
      linkedStockProductId: input.linkedStockProductId,
      expiryTracking: input.expiryTracking ?? true,
      expiryDate: input.expiryDate,
      status: input.status ?? 'Active',
      isStockItem: input.isStockItem ?? false,
      createdAt: now,
      updatedAt: now,
    };
    writeLocal(KEY, [created, ...items]);
    return created;
  },

  async update(id: string, input: ProductUpdateInput): Promise<Product> {
    const items = loadAll();
    const idx = items.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Product not found.');

    const updated: Product = {
      ...items[idx],
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.categoryId !== undefined
        ? {
            categoryId: input.categoryId,
            category: resolveCategoryName(input.categoryId),
          }
        : {}),
      ...(input.description !== undefined
        ? { description: input.description.trim() }
        : {}),
      ...(input.price !== undefined ? { price: Number(input.price) } : {}),
      ...(input.wholesalePrice !== undefined
        ? { wholesalePrice: Number(input.wholesalePrice) }
        : {}),
      ...(input.purchasePrice !== undefined
        ? { purchasePrice: Number(input.purchasePrice) }
        : {}),
      ...(input.stock !== undefined ? { stock: Number(input.stock) } : {}),
      ...(input.lowStockAlert !== undefined
        ? { lowStockAlert: Number(input.lowStockAlert) }
        : {}),
      ...(input.image !== undefined ? { image: input.image } : {}),
      ...(input.barcode !== undefined ? { barcode: input.barcode.trim() } : {}),
      ...(input.sku !== undefined ? { sku: input.sku.trim() } : {}),
      ...(input.tax !== undefined ? { tax: Number(input.tax) } : {}),
      ...(input.unit !== undefined ? { unit: input.unit } : {}),
      ...(input.supplier !== undefined ? { supplier: input.supplier } : {}),
      ...(input.preferredSupplierId !== undefined
        ? { preferredSupplierId: input.preferredSupplierId }
        : {}),
      ...(input.expiryTracking !== undefined
        ? { expiryTracking: input.expiryTracking }
        : {}),
      ...(input.expiryDate !== undefined ? { expiryDate: input.expiryDate } : {}),
      ...(input.allowedSellingUnits !== undefined
        ? { allowedSellingUnits: input.allowedSellingUnits }
        : {}),
      ...(input.unitConversions !== undefined
        ? { unitConversions: input.unitConversions }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.isStockItem !== undefined ? { isStockItem: input.isStockItem } : {}),
      updatedAt: new Date().toISOString(),
    };
    const next = [...items];
    next[idx] = updated;
    writeLocal(KEY, next);
    return updated;
  },

  async remove(id: string): Promise<void> {
    const items = loadAll();
    writeLocal(KEY, items.filter((p) => p.id !== id));
  },
};
