import {
  INITIAL_PRODUCTS,
  INITIAL_STOCK_BATCHES,
  INITIAL_STOCK_MOVEMENTS,
} from '../data/mockData';
import { generateLocalId, readLocal, writeLocal } from '../lib/localStore';
import {
  Product,
  SellingUnit,
  StockBatch,
  StockMovement,
  StockMovementType,
  StockStatusLabel,
  SupplierPurchase,
} from '../types';

const PRODUCTS_KEY = 'products';
const BATCHES_KEY = 'stock_batches';
const MOVEMENTS_KEY = 'stock_movements';

export const resolveCanonicalProductId = (
  productId: string,
  products: Product[],
): string => {
  const prod = products.find((p) => p.id === productId);
  return prod?.linkedStockProductId || productId;
};

export const getUnitFactorToBase = (
  product: Product,
  sellingUnit: SellingUnit,
): number => {
  const custom = product.unitConversions?.find((c) => c.unit === sellingUnit);
  if (custom) return custom.factorToBase;
  if (sellingUnit === 'Tray') return 30;
  if (sellingUnit === 'Dozen') return 12;
  if (sellingUnit === 'g' && product.unit === 'kg') return 0.001;
  return 1;
};

export const getUnitPrice = (
  product: Product,
  sellingUnit: SellingUnit,
  saleType: 'Retail' | 'Wholesale',
): number => {
  const custom = product.unitConversions?.find((c) => c.unit === sellingUnit);
  if (custom) {
    if (saleType === 'Wholesale' && custom.wholesalePrice !== undefined) {
      return custom.wholesalePrice;
    }
    if (saleType === 'Retail' && custom.retailPrice !== undefined) {
      return custom.retailPrice;
    }
  }
  const basePrice = saleType === 'Wholesale' ? product.wholesalePrice : product.price;
  const factor = getUnitFactorToBase(product, sellingUnit);
  return Math.round(basePrice * factor * 100) / 100;
};

export const getEffectivePhysicalStock = (
  product: Product,
  allProducts: Product[],
): number => {
  const canonicalId = product.linkedStockProductId || product.id;
  const canonical = allProducts.find((p) => p.id === canonicalId) || product;
  return Number(canonical.stock || 0);
};

export const getEffectiveReservedStock = (
  product: Product,
  allProducts: Product[],
): number => {
  const canonicalId = product.linkedStockProductId || product.id;
  const canonical = allProducts.find((p) => p.id === canonicalId) || product;
  return Number(canonical.reservedStock || 0);
};

export const getAvailableStock = (
  product: Product,
  allProducts: Product[],
): number => {
  const physical = getEffectivePhysicalStock(product, allProducts);
  const reserved = getEffectiveReservedStock(product, allProducts);
  return Math.max(0, Math.round((physical - reserved) * 1000) / 1000);
};

export const getStockStatusLabel = (
  product: Product,
  allProducts: Product[],
): StockStatusLabel => {
  const physical = getEffectivePhysicalStock(product, allProducts);
  if (physical <= 0) return 'Out of Stock';

  if (product.expiryDate) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const exp = new Date(product.expiryDate);
    exp.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return 'Expired';
    if (diffDays <= 2) return 'Expiring Soon';
  }

  if (physical <= product.lowStockAlert) return 'Low Stock';
  return 'In Stock';
};

export const formatStockQty = (qty: number, unit: string): string => {
  const rounded = unit === 'kg' ? Math.round(qty * 1000) / 1000 : Math.round(qty);
  return `${unit === 'kg' ? rounded.toFixed(3).replace(/\.?0+$/, '') : rounded} ${unit}`;
};

export const inventoryService = {
  getBatches(): StockBatch[] {
    return readLocal<StockBatch[]>(BATCHES_KEY, INITIAL_STOCK_BATCHES);
  },

  saveBatches(batches: StockBatch[]): void {
    writeLocal(BATCHES_KEY, batches);
  },

  getMovements(): StockMovement[] {
    return readLocal<StockMovement[]>(MOVEMENTS_KEY, INITIAL_STOCK_MOVEMENTS);
  },

  saveMovements(movements: StockMovement[]): void {
    writeLocal(MOVEMENTS_KEY, movements);
  },

  syncLinkedProducts(products: Product[]): Product[] {
    return products.map((p) => {
      if (!p.linkedStockProductId) return p;
      const target = products.find((t) => t.id === p.linkedStockProductId);
      if (!target) return p;
      return {
        ...p,
        stock: target.stock,
        reservedStock: target.reservedStock,
      };
    });
  },

  // Reverse only stock that is still traceable to this invoice and entirely unused.
  reverseUnusedPurchase(purchase: SupplierPurchase, performedBy: string): {
    products: Product[]; batches: StockBatch[]; movements: StockMovement[];
  } {
    const products = readLocal<Product[]>(PRODUCTS_KEY, INITIAL_PRODUCTS);
    const batches = this.getBatches();
    const movements = this.getMovements();
    const linked = batches.filter(b => b.purchaseId === purchase.id);
    const roundQty = (n: number) => Math.round(n * 1000) / 1000;
    const expected = new Map<string, number>();
    for (const item of purchase.items) {
      const qty = purchase.purchaseStatus === 'Received' ? item.baseQuantity : item.receivedBaseQuantity;
      if (qty <= 0) continue;
      const id = resolveCanonicalProductId(item.productId, products);
      expected.set(id, roundQty((expected.get(id) ?? 0) + qty));
    }
    if (!expected.size || !linked.length ||
      linked.some(b => b.initialQuantity <= 0 || b.initialQuantity !== b.remainingQuantity || !expected.has(b.productId))) {
      throw new Error('Stock has already been used, or the original purchase batches cannot be verified.');
    }
    const nextProducts = [...products];
    const corrections: StockMovement[] = [];
    const timestamp = new Date().toISOString();
    for (const [id, qty] of expected) {
      const index = products.findIndex(p => p.id === id);
      const product = products[index];
      const own = linked.filter(b => b.productId === id);
      if (!product || roundQty(own.reduce((sum, b) => sum + b.initialQuantity, 0)) !== qty ||
        roundQty(product.stock - qty) < (product.reservedStock || 0)) {
        throw new Error('Received or reserved stock cannot be safely reversed.');
      }
      // Do not rewrite stock cost history if there have been later unrelated stock movements.
      const firstReceipt = movements.filter(m => m.productId === id &&
        m.referenceId === purchase.purchaseInvoiceNumber && m.movementType === 'Supplier Purchase')
        .map(m => m.createdAt).sort()[0];
      if (!firstReceipt || movements.some(m => m.productId === id && m.createdAt >= firstReceipt &&
          !(m.referenceId === purchase.purchaseInvoiceNumber && m.movementType === 'Supplier Purchase'))) {
        throw new Error('Later inventory activity exists for ' + product.name + '. Deletion blocked.');
      }
      const remaining = roundQty(product.stock - qty);
      const removedValue = own.reduce((sum, b) => sum + b.initialQuantity * b.costPerBaseUnit, 0);
      const remainingValue = product.stock * product.purchasePrice - removedValue;
      // Weighted-average costs in the existing app are rounded to cents.
      if (remainingValue < -Math.max(0.01, product.stock * 0.01)) throw new Error('Stock valuation cannot be safely reversed.');
      const cost = remaining > 0 ? Math.max(0, Math.round(remainingValue / remaining * 100) / 100) : product.purchasePrice;
      const otherBatches = batches.filter(b => b.productId === id && b.purchaseId !== purchase.id && b.remainingQuantity > 0);
      const expiryDate = otherBatches.map(b => b.expiryDate).filter((d): d is string => Boolean(d)).sort()[0];
      nextProducts[index] = { ...product, stock: remaining, purchasePrice: cost, expiryDate, updatedAt: timestamp };
      corrections.push({
        id: generateLocalId('mov'), productId: id, productName: product.name,
        movementType: 'Stock Adjustment', quantity: -qty, unit: product.unit,
        previousStock: product.stock, newStock: remaining,
        referenceId: purchase.purchaseInvoiceNumber,
        reason: 'Reversal of deleted supplier purchase', performedBy, createdAt: timestamp,
      });
    }
    const synced = this.syncLinkedProducts(nextProducts);
    const nextBatches = batches.filter(b => b.purchaseId !== purchase.id);
    const nextMovements = [...corrections, ...movements];
    writeLocal(PRODUCTS_KEY, synced);
    this.saveBatches(nextBatches);
    this.saveMovements(nextMovements);
    return { products: synced, batches: nextBatches, movements: nextMovements };
  },

  adjustStock(params: {
    productId: string;
    deltaBaseQty: number;
    movementType: StockMovementType;
    referenceId?: string;
    reason?: string;
    batchNumber?: string;
    performedBy: string;
    newCostPerBaseUnit?: number;
    supplierId?: string;
    supplierName?: string;
    expiryDate?: string;
    purchaseId?: string;
  }): { products: Product[]; batches: StockBatch[]; movements: StockMovement[] } {
    const products = readLocal<Product[]>(PRODUCTS_KEY, INITIAL_PRODUCTS);
    const canonicalId = resolveCanonicalProductId(params.productId, products);
    const targetIdx = products.findIndex((p) => p.id === canonicalId);
    if (targetIdx === -1) {
      throw new Error('Product not found in inventory.');
    }

    const target = products[targetIdx];
    const previousStock = Number(target.stock || 0);
    const newStock = Math.round((previousStock + params.deltaBaseQty) * 1000) / 1000;

    if (!Number.isFinite(params.deltaBaseQty) || newStock < (target.reservedStock || 0)) {
      throw new Error(
        `Insufficient stock for ${target.name}. Available: ${previousStock} ${target.unit}, requested deduction: ${Math.abs(params.deltaBaseQty)} ${target.unit}.`,
      );
    }

    // Weighted average purchase cost update on incoming stock
    let updatedPurchasePrice = target.purchasePrice;
    if (
      params.deltaBaseQty > 0 &&
      params.newCostPerBaseUnit !== undefined &&
      params.newCostPerBaseUnit > 0
    ) {
      const totalValue =
        previousStock * target.purchasePrice +
        params.deltaBaseQty * params.newCostPerBaseUnit;
      const totalQty = previousStock + params.deltaBaseQty;
      updatedPurchasePrice =
        totalQty > 0
          ? Math.round((totalValue / totalQty) * 100) / 100
          : params.newCostPerBaseUnit;
    }

    const updatedProducts = [...products];
    updatedProducts[targetIdx] = {
      ...target,
      stock: newStock,
      purchasePrice: updatedPurchasePrice,
      expiryDate: params.expiryDate || target.expiryDate,
      updatedAt: new Date().toISOString(),
    };

    const syncedProducts = this.syncLinkedProducts(updatedProducts);
    writeLocal(PRODUCTS_KEY, syncedProducts);

    // Update batches (add batch on positive stock-in, deduct FEFO on negative stock-out)
    let batches = this.getBatches();
    if (params.deltaBaseQty > 0) {
      const newBatch: StockBatch = {
        id: generateLocalId('batch'),
        batchNumber:
          params.batchNumber ||
          `BTH-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`,
        productId: canonicalId,
        productName: target.name,
        supplierId: params.supplierId,
        supplierName: params.supplierName,
        purchaseId: params.purchaseId,
        receivedDate: new Date().toISOString().slice(0, 10),
        expiryDate: params.expiryDate || target.expiryDate,
        initialQuantity: params.deltaBaseQty,
        remainingQuantity: params.deltaBaseQty,
        costPerBaseUnit: params.newCostPerBaseUnit ?? target.purchasePrice,
        unit: target.unit,
        status: 'Active',
      };
      batches = [newBatch, ...batches];
    } else if (params.deltaBaseQty < 0) {
      let remainingToDeduct = Math.abs(params.deltaBaseQty);
      // FEFO: earliest expiry first
      const productBatches = batches
        .filter((b) => b.productId === canonicalId && b.remainingQuantity > 0)
        .sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999'));

      const batchUpdates = new Map<string, number>();
      for (const b of productBatches) {
        if (remainingToDeduct <= 0) break;
        if (params.batchNumber && b.batchNumber !== params.batchNumber) continue;
        const deduct = Math.min(b.remainingQuantity, remainingToDeduct);
        batchUpdates.set(b.id, Math.round((b.remainingQuantity - deduct) * 1000) / 1000);
        remainingToDeduct = Math.round((remainingToDeduct - deduct) * 1000) / 1000;
      }

      batches = batches.map((b) => {
        if (!batchUpdates.has(b.id)) return b;
        const rem = batchUpdates.get(b.id)!;
        return {
          ...b,
          remainingQuantity: rem,
          status: rem <= 0 ? 'Depleted' : b.status,
        };
      });
    }
    this.saveBatches(batches);

    // Record stock movement ledger entry
    const movement: StockMovement = {
      id: generateLocalId('mov'),
      productId: canonicalId,
      productName: target.name,
      batchNumber: params.batchNumber,
      movementType: params.movementType,
      quantity: params.deltaBaseQty,
      unit: target.unit,
      previousStock,
      newStock,
      referenceId: params.referenceId,
      reason: params.reason,
      performedBy: params.performedBy,
      createdAt: new Date().toISOString(),
    };
    const movements = [movement, ...this.getMovements()];
    this.saveMovements(movements);

    return { products: syncedProducts, batches, movements };
  },

  reserveStock(productId: string, baseQty: number): Product[] {
    const products = readLocal<Product[]>(PRODUCTS_KEY, INITIAL_PRODUCTS);
    const canonicalId = resolveCanonicalProductId(productId, products);
    const idx = products.findIndex((p) => p.id === canonicalId);
    if (idx === -1) throw new Error('Product not found.');

    const target = products[idx];
    const available = getAvailableStock(target, products);
    if (available < baseQty) {
      throw new Error(
        `Insufficient available stock to reserve ${target.name}. Available: ${available} ${target.unit}, Requested: ${baseQty} ${target.unit}.`,
      );
    }

    const updated = [...products];
    updated[idx] = {
      ...target,
      reservedStock: Math.round(((target.reservedStock || 0) + baseQty) * 1000) / 1000,
    };
    const synced = this.syncLinkedProducts(updated);
    writeLocal(PRODUCTS_KEY, synced);
    return synced;
  },

  releaseReservedStock(productId: string, baseQty: number): Product[] {
    const products = readLocal<Product[]>(PRODUCTS_KEY, INITIAL_PRODUCTS);
    const canonicalId = resolveCanonicalProductId(productId, products);
    const idx = products.findIndex((p) => p.id === canonicalId);
    if (idx === -1) return products;

    const target = products[idx];
    const updated = [...products];
    updated[idx] = {
      ...target,
      reservedStock: Math.max(
        0,
        Math.round(((target.reservedStock || 0) - baseQty) * 1000) / 1000,
      ),
    };
    const synced = this.syncLinkedProducts(updated);
    writeLocal(PRODUCTS_KEY, synced);
    return synced;
  },
};
