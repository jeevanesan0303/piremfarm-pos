import { INITIAL_ORDERS } from '../data/mockData';
import { readLocal, writeLocal } from '../lib/localStore';
import { orderEditTotals, validateOrderEdit } from '../utils/orderEdit';
import {
  CreateOrderInput,
  Order,
  OrderPaymentStatus,
  OrderStatus,
  Product,
  UpdateOrderInput,
} from '../types';

const KEY = 'orders';

const loadAll = (): Order[] => readLocal<Order[]>(KEY, INITIAL_ORDERS);

export const getOrders = async (_products: Product[]): Promise<Order[]> => {
  return [...loadAll()].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
};

export const createOrder = async (
  input: CreateOrderInput,
  _products: Product[]
): Promise<Order> => {
  if (!input.items.length) {
    throw new Error('The cart is empty.');
  }

  const orders = loadAll();
  const now = new Date();
  const subtotal = Math.round(
    input.items.reduce(
      (sum, item) => sum + Number(item.price || item.product.price) * Number(item.quantity),
      0
    ) * 100
  ) / 100;
  const discount = Math.round((Number(input.discount) || 0) * 100) / 100;
  const taxable = Math.max(0, subtotal - discount);
  const tax = Math.round(taxable * ((Number(input.taxPercentage) || 0) / 100) * 100) / 100;
  const total = Math.round((taxable + tax) * 100) / 100;

  const orderNumber = `PF-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase()}`;

  const created: Order = {
    id: orderNumber,
    saleType: input.saleType ?? 'Retail',
    customerId: input.customerId ?? null,
    customerName: input.customerName?.trim() || input.shopName?.trim() || 'Walk-in Customer',
    customerPhone: input.customerPhone?.trim() || '',
    shopId: input.shopId ?? null,
    shopName: input.shopName,
    cashierName: input.cashierName || 'Staff',
    items: input.items.map((item, idx) => ({
      ...item,
      itemId: item.itemId || `item-${Date.now()}-${idx}`,
      productId: item.productId || item.product.id,
    })),
    subtotal,
    discount,
    tax,
    total,
    paidAmount: input.paidAmount ?? total,
    changeAmount: input.changeAmount ?? 0,
    type: input.orderType,
    status: 'Completed',
    paymentMethod: input.paymentMethod,
    paymentStatus: input.paymentStatus ?? 'Paid',
    date: now.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    time: now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
    createdAt: now.toISOString(),
    notes: input.notes?.trim() || undefined,
  };

  writeLocal(KEY, [created, ...orders]);
  return created;
};

export const updateOrder = async (
  orderNumber: string,
  updates: UpdateOrderInput,
  products: Product[]
): Promise<Order> => {
  validateOrderEdit(updates);
  const orders = loadAll();
  const idx = orders.findIndex((o) => o.id === orderNumber);
  if (idx === -1) throw new Error('Order not found.');

  const existing = orders[idx];
  const editItems = updates.items ?? [];
  const discount = Number(updates.discount ?? 0);
  const totals = orderEditTotals(editItems, discount, updates.original ?? existing);

  const updated: Order = {
    ...existing,
    customerName: updates.customerName.trim(),
    customerPhone: updates.customerPhone?.trim() || '',
    type: updates.orderType,
    paymentMethod: updates.paymentMethod,
    paymentStatus: updates.paymentStatus,
    notes: updates.notes?.trim() || undefined,
    items: editItems.map((line, i) => {
      const matched = products.find((p) => p.id === line.productId);
      const product: Product = matched
        ? { ...matched, name: line.name }
        : {
            id: line.productId || `item-${i}`,
            name: line.name,
            category: 'General',
            price: Number(line.price),
            wholesalePrice: Number(line.price),
            purchasePrice: 0,
            stock: 0,
            lowStockAlert: 0,
            image: '',
            barcode: '',
            sku: '',
            tax: 0,
            unit: 'Piece',
            status: 'Active',
          };
      return {
        itemId: line.itemId || `item-${Date.now()}-${i}`,
        productId: line.productId,
        product,
        quantity: line.quantity,
        price: Number(line.price),
        notes: line.notes,
      };
    }),
    subtotal: totals.subtotal,
    discount,
    tax: totals.tax,
    total: totals.total,
  };

  const next = [...orders];
  next[idx] = updated;
  writeLocal(KEY, next);
  return updated;
};

export const updateOrderStatus = async (
  orderNumber: string,
  status: OrderStatus
): Promise<void> => {
  const orders = loadAll();
  writeLocal(
    KEY,
    orders.map((o) => (o.id === orderNumber ? { ...o, status } : o))
  );
};

export const updateOrderPaymentStatus = async (
  orderNumber: string,
  status: OrderPaymentStatus
): Promise<void> => {
  const orders = loadAll();
  writeLocal(
    KEY,
    orders.map((o) => (o.id === orderNumber ? { ...o, paymentStatus: status } : o))
  );
};

export const deactivateOrder = async (orderNumber: string): Promise<void> => {
  await updateOrderStatus(orderNumber, 'Cancelled');
};

export const restoreOrder = async (orderNumber: string): Promise<void> => {
  await updateOrderStatus(orderNumber, 'Completed');
};

export const permanentlyDeleteOrder = async (orderNumber: string): Promise<void> => {
  const orders = loadAll();
  writeLocal(KEY, orders.filter((o) => o.id !== orderNumber));
};
