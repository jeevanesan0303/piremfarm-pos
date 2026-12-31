import {
  INITIAL_EXPENSES,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_PURCHASES,
  INITIAL_SHOPS,
  INITIAL_SUPPLIERS,
  INITIAL_WHOLESALE_ORDERS,
} from '../data/mockData';
import { readLocal } from '../lib/localStore';
import {
  DashboardData,
  Expense,
  Order,
  Product,
  Shop,
  Supplier,
  SupplierPurchase,
  WholesaleOrder,
} from '../types';

const startOfLocalDay = (date: Date): Date => {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
};

const addDays = (date: Date, amount: number): Date => {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
};

export const getDashboardData = async (): Promise<DashboardData> => {
  const orders = readLocal<Order[]>('orders', INITIAL_ORDERS);
  const wholesaleOrders = readLocal<WholesaleOrder[]>(
    'wholesale_orders',
    INITIAL_WHOLESALE_ORDERS,
  );
  const purchases = readLocal<SupplierPurchase[]>('supplier_purchases', INITIAL_PURCHASES);
  const shops = readLocal<Shop[]>('shops', INITIAL_SHOPS);
  const suppliers = readLocal<Supplier[]>('suppliers', INITIAL_SUPPLIERS);
  const products = readLocal<Product[]>('products', INITIAL_PRODUCTS);
  const expenses = readLocal<Expense[]>('expenses', INITIAL_EXPENSES);

  const todayStart = startOfLocalDay(new Date());
  const tomorrowStart = addDays(todayStart, 1);
  const todayDateStr = `${todayStart.getFullYear()}-${String(
    todayStart.getMonth() + 1,
  ).padStart(2, '0')}-${String(todayStart.getDate()).padStart(2, '0')}`;

  const isInToday = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= todayStart.getTime() && t < tomorrowStart.getTime();
  };

  const todayRetailOrders = orders.filter(
    (o) => o.status !== 'Cancelled' && isInToday(o.createdAt),
  );
  const todayRetailSales = todayRetailOrders.reduce(
    (sum, o) => sum + Number(o.total || 0),
    0,
  );

  const todayWholesale = wholesaleOrders.filter(
    (w) => w.orderStatus !== 'Cancelled' && w.orderDate === todayDateStr,
  );
  const todayWholesaleSales = todayWholesale.reduce(
    (sum, w) => sum + Number(w.grandTotal || 0),
    0,
  );

  const todayPurchases = purchases
    .filter((p) => p.purchaseStatus !== 'Cancelled' && p.purchaseDate === todayDateStr)
    .reduce((sum, p) => sum + Number(p.grandTotal || 0), 0);

  // COGS for today's retail + wholesale
  const retailCogs = todayRetailOrders.reduce(
    (sum, o) =>
      sum +
      o.items.reduce(
        (s, item) =>
          s +
          Number(item.baseQuantity ?? item.quantity) *
            Number(item.product.purchasePrice || 0),
        0,
      ),
    0,
  );
  const wholesaleCogs = todayWholesale.reduce(
    (sum, w) =>
      sum +
      w.items.reduce(
        (s, item) =>
          s + Number(item.baseQuantity) * Number(item.costPricePerBase || 0),
        0,
      ),
    0,
  );

  const todayTotalSales = todayRetailSales + todayWholesaleSales;
  const todayGrossProfit = todayTotalSales - (retailCogs + wholesaleCogs);

  const totalRegisteredShops = shops.filter((s) => s.status === 'Active').length;
  const shopOutstandingBalance = shops.reduce(
    (sum, s) => sum + Number(s.currentOutstandingBalance || 0),
    0,
  );
  const supplierOutstandingBalance = suppliers.reduce(
    (sum, s) => sum + Number(s.currentOutstandingBalance || 0),
    0,
  );

  // Canonical stock (skip linked products to avoid double-counting egg trays)
  const canonicalProducts = products.filter((p) => !p.linkedStockProductId);
  const chickenStockKg = canonicalProducts
    .filter((p) => p.unit === 'kg')
    .reduce((sum, p) => sum + Number(p.stock || 0), 0);
  const eggStockPieces = canonicalProducts
    .filter((p) => p.unit === 'Piece')
    .reduce((sum, p) => sum + Number(p.stock || 0), 0);
  const lowStockProductsCount = canonicalProducts.filter(
    (p) => p.status === 'Active' && p.stock <= p.lowStockAlert,
  ).length;

  const todayExpenses = expenses
    .filter((e) => e.date === todayDateStr)
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  return {
    metrics: {
      todayTotalSales,
      todayRetailSales,
      todayWholesaleSales,
      todayPurchases,
      todayGrossProfit,
      totalRegisteredShops,
      shopOutstandingBalance,
      supplierOutstandingBalance,
      chickenStockKg: Math.round(chickenStockKg * 1000) / 1000,
      eggStockPieces: Math.round(eggStockPieces),
      lowStockProductsCount,
      todayExpenses,
    },
    generatedAt: new Date().toISOString(),
  };
};
