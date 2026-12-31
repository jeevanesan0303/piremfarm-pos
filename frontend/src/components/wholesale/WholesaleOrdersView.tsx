import {confirmAction,alertError} from '../../lib/alerts';
import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Plus,
  Search,
  Eye,
  CheckCircle2,
  XCircle,
  Printer,
  Download,
  X,
  Trash2,
  Pencil,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getAvailableStock,
  getUnitFactorToBase,
  getUnitPrice,
} from '../../services/inventoryService';
import {
  SellingUnit,
  WholesaleOrder,
  WholesaleOrderItem,
} from '../../types';
import { exportReportExcel } from '../../utils/reportExport';

export const WholesaleOrdersView: React.FC = () => {
  const {
    wholesaleOrders,
    shops,
    products,
    createWholesaleOrder,
    editEggSale,
    deleteEggSale,
    shopPayments,
    confirmWholesaleOrder,
    deliverWholesaleOrder,
    cancelWholesaleOrder,
    settings,
    currentUser,
  } = useApp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<WholesaleOrder | null>(null);
  const [dueDate, setDueDate] = useState('');
  const financialLocked = editingOrder !== null && (editingOrder.stockDeducted ||
    editingOrder.orderStatus === 'Delivered' || editingOrder.paidAmount > 0 ||
    shopPayments.some(p => p.allocations.some(a => a.wholesaleOrderId === editingOrder.id)));
  const availableForEdit = (productId: string) => {
    const product = products.find(p => p.id === productId);
    if (!product) return 0;
    const canonical = product.linkedStockProductId || product.id;
    const released = editingOrder?.stockReserved ? editingOrder.items.reduce((sum, item) => {
      const p = products.find(x => x.id === item.productId);
      return sum + ((p?.linkedStockProductId || p?.id) === canonical ? item.baseQuantity : 0);
    }, 0) : 0;
    return getAvailableStock(product, products) + released;
  };
  const [viewingOrder, setViewingOrder] = useState<WholesaleOrder | null>(null);
  const [printMode, setPrintMode] = useState<'invoice' | 'delivery'>('invoice');

  // Create order form
  const [shopId, setShopId] = useState('');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [deliveryCharge, setDeliveryCharge] = useState<number>(0);
  const [discount, setDiscount] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<WholesaleOrderItem[]>([]);
  const [selProdId, setSelProdId] = useState('');
  const [selUnit, setSelUnit] = useState<SellingUnit>('Tray');
  const [selQty, setSelQty] = useState<number>(1);
  const [formError, setFormError] = useState('');

  const filteredOrders = useMemo(() => {
    const q = search.toLowerCase().trim();
    return wholesaleOrders.filter((o) => {
      if (statusFilter !== 'All' && o.orderStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        o.invoiceNumber.toLowerCase().includes(q) ||
        o.shopName.toLowerCase().includes(q)
      );
    });
  }, [wholesaleOrders, search, statusFilter]);

  const handleSelectProduct = (prodId: string) => {
    setSelProdId(prodId);
    const prod = activeProducts.find((p) => p.id === prodId);
    if (prod) {
      setSelUnit(prod.allowedSellingUnits?.[0] || prod.unit);
    }
  };

  const handleAddLineItem = () => {
    const prod = activeProducts.find((p) => p.id === selProdId);
    if (!prod || !Number.isSafeInteger(selQty) || selQty <= 0) {
      setFormError('Select eggs and enter a positive whole quantity.');
      return;
    }
    setFormError('');
    const factor = getUnitFactorToBase(prod, selUnit);
    const price = getUnitPrice(prod, selUnit, 'Wholesale');
    const requested = items.filter(i => i.productId === prod.id).reduce((sum, i) => sum + i.baseQuantity, 0) + selQty * factor;
    if (!Number.isFinite(factor) || factor <= 0 || !Number.isFinite(price) || price <= 0 || requested > availableForEdit(prod.id)) {
      setFormError('Check available egg stock, unit conversion and wholesale price.');
      return;
    }
    const line: WholesaleOrderItem = {
      id: `wsi-${Date.now()}-${items.length}`,
      productId: prod.id,
      productName: prod.name,
      sku: prod.sku,
      quantity: selQty,
      sellingUnit: selUnit,
      baseQuantity: Math.round(selQty * factor * 1000) / 1000,
      baseUnit: prod.unit,
      wholesaleUnitPrice: price,
      costPricePerBase: prod.purchasePrice,
      lineTotal: Math.round(selQty * price * 100) / 100,
    };
    setItems((prev) => [...prev, line]);
    setSelQty(1);
  };

  const openNew = () => {
    setEditingOrder(null); setDueDate(''); setShopId(''); setItems([]);
    setExpectedDeliveryDate(new Date().toISOString().slice(0, 10));
    setDeliveryCharge(0); setDiscount(0); setNotes(''); setSelProdId(''); setSelQty(1);
    setFormError(''); setIsCreateOpen(true);
  };
  const openEdit = (order: WholesaleOrder) => {
    setEditingOrder(order); setShopId(order.shopId); setDueDate(order.dueDate);
    setExpectedDeliveryDate(order.expectedDeliveryDate); setDeliveryCharge(order.deliveryCharge);
    setDiscount(order.discount); setNotes(order.notes || ''); setItems(order.items.map(item => ({ ...item })));
    setSelProdId(''); setSelQty(1); setFormError(''); setIsCreateOpen(true);
  };
  const handleDelete = async (order: WholesaleOrder) => {
    if (!(await confirmAction(`Delete ${order.invoiceNumber}? Eligible reservations and shop balances will be reversed.`))) return;
    await handleAction(() => deleteEggSale(order.id));
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (editingOrder) {
      try {
        await editEggSale(editingOrder.id, { shopId, expectedDeliveryDate, dueDate, deliveryCharge, discount, notes, items });
        setIsCreateOpen(false); setEditingOrder(null);
      } catch (err) { setFormError(err instanceof Error ? err.message : 'Unable to edit egg sale.'); }
      return;
    }
    const shop = shops.find((s) => s.id === shopId);
    if (!shop || shop.status !== 'Active') {
      setFormError('Please select a registered shop.');
      return;
    }
    if (items.length === 0) {
      setFormError('Add at least one egg product.');
      return;
    }

    for (const item of items) {
      const prod = activeProducts.find(p => p.id === item.productId);
      const qty = items.filter(i => i.productId === item.productId).reduce((sum, i) => sum + i.baseQuantity, 0);
      if (!prod || qty > getAvailableStock(prod, products)) {
        setFormError('Egg stock has changed. Please review the quantities.');
        return;
      }
    }
    const subtotal = Math.round(
      items.reduce((s, i) => s + i.lineTotal, 0) * 100,
    ) / 100;
    const grandTotal = Math.max(
      0,
      Math.round((subtotal - discount + deliveryCharge) * 100) / 100,
    );
    const todayStr = new Date().toISOString().slice(0, 10);
    const dueDays =
      shop.paymentTerms === '7 Days'
        ? 7
        : shop.paymentTerms === '14 Days'
        ? 14
        : shop.paymentTerms === '30 Days'
        ? 30
        : 0;
    const due = new Date();
    due.setDate(due.getDate() + dueDays);

    try {
    await createWholesaleOrder({
      shopId: shop.id,
      shopName: shop.shopName,
      ownerName: shop.ownerName,
      shopPhone: shop.primaryPhone,
      shopAddress: `${shop.address}, ${shop.city}`,
      orderDate: todayStr,
      dueDate: due.toISOString().slice(0, 10),
      expectedDeliveryDate,
      items,
      subtotal,
      discount,
      deliveryCharge,
      grandTotal,
      paidAmount: 0,
      outstandingAmount: grandTotal,
      paymentStatus: 'Unpaid',
      orderStatus: 'Pending',
      deliveryStatus: 'Pending',
      stockReserved: false,
      stockDeducted: false,
      createdBy: currentUser?.name || 'Staff',
      notes: notes.trim() || undefined,
    });

    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save egg sale.');
      return;
    }
    setIsCreateOpen(false);
    setItems([]);
    setShopId('');
    setDiscount(0);
    setDeliveryCharge(0);
    setNotes('');
  };

  const handleAction = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (err) {
      void alertError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleExport = () => {
    exportReportExcel({
      reportName: 'Prem_Farm_Egg_Sales',
      storeName: settings.storeName,
      period: new Date().toISOString().slice(0, 10),
      currency: settings.currency,
      columns: [
        { key: 'invoice', label: 'Invoice #' },
        { key: 'shop', label: 'Shop' },
        { key: 'date', label: 'Order Date' },
        { key: 'dueDate', label: 'Due Date' },
        { key: 'total', label: 'Grand Total' },
        { key: 'paid', label: 'Paid' },
        { key: 'outstanding', label: 'Outstanding' },
        { key: 'paymentStatus', label: 'Payment Status' },
        { key: 'orderStatus', label: 'Order Status' },
      ],
      rows: filteredOrders.map((o) => ({
        invoice: o.invoiceNumber,
        shop: o.shopName,
        date: o.orderDate,
        dueDate: o.dueDate,
        total: o.grandTotal,
        paid: o.paidAmount,
        outstanding: o.outstandingAmount,
        paymentStatus: o.paymentStatus,
        orderStatus: o.orderStatus,
      })),
    });
  };

  const activeProducts = products.filter((p) => p.status === 'Active' && /\beggs?\b/i.test(`${p.category} ${p.name}`) && !/\b(kg|gram)\b/i.test(p.unit));
  const selectedProd = activeProducts.find((p) => p.id === selProdId);

  return (
    <div className="p-6 space-y-5 bg-[#FFFBEB] min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-brand-700" />
            Egg Sales
          </h1>
          <p className="text-xs text-gray-600 mt-0.5">
            Sell eggs to registered shops, complete sales to deduct stock, and collect balances in Shop Payments.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="px-3.5 py-2 rounded-xl bg-gold-400 text-brand-900 text-xs font-bold hover:bg-gold-500 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export
          </button>
          <button
            type="button"
            onClick={openNew}
            className="px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-bold hover:bg-brand-800 flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" /> New Egg Sale
          </button>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3 items-center justify-between">
          <div className="relative flex-1 min-w-55">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice # or shop name..."
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold"
          >
            <option value="All">All Order Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Ready for Delivery">Ready for Delivery</option>
            <option value="Delivered">Delivered</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px] border-b border-gray-200">
              <tr>
                <th className="p-3">Invoice #</th>
                <th className="p-3">Registered Shop</th>
                <th className="p-3">Order / Due Date</th>
                <th className="p-3 text-right">Grand Total</th>
                <th className="p-3 text-right">Paid</th>
                <th className="p-3 text-right">Outstanding</th>
                <th className="p-3">Payment</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredOrders.map((o) => (
                <tr key={o.id} className="hover:bg-amber-50/40">
                  <td className="p-3 font-mono font-bold text-gray-900">{o.invoiceNumber}</td>
                  <td className="p-3">
                    <p className="font-bold text-gray-900">{o.shopName}</p>
                    <p className="text-[10px] text-gray-500">{o.items.length} line item(s)</p>
                  </td>
                  <td className="p-3">
                    <p>{o.orderDate}</p>
                    <p className="text-[10px] text-gray-500">Due: {o.dueDate}</p>
                  </td>
                  <td className="p-3 text-right font-mono font-bold">
                    {settings.currency} {o.grandTotal.toLocaleString()}
                  </td>
                  <td className="p-3 text-right font-mono text-green-700">
                    {settings.currency} {o.paidAmount.toLocaleString()}
                  </td>
                  <td className="p-3 text-right font-mono font-bold text-brand-700">
                    {settings.currency} {o.outstandingAmount.toLocaleString()}
                  </td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        o.paymentStatus === 'Paid'
                          ? 'bg-green-100 text-green-700'
                          : o.paymentStatus === 'Partially Paid'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {o.paymentStatus}
                    </span>
                  </td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        o.orderStatus === 'Delivered'
                          ? 'bg-green-100 text-green-700'
                          : o.orderStatus === 'Cancelled'
                          ? 'bg-gray-200 text-gray-600'
                          : 'bg-yellow-100 text-yellow-900'
                      }`}
                    >
                      {o.orderStatus}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setViewingOrder(o);
                          setPrintMode('invoice');
                        }}
                        title="View / Print Invoice"
                        className="p-1.5 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      {o.orderStatus !== 'Cancelled' && (
                        <button type="button" onClick={() => openEdit(o)} title="Edit egg sale" aria-label="Edit egg sale"
                          className="p-1.5 rounded-lg bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-yellow-300 cursor-pointer">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button type="button" onClick={() => handleDelete(o)} title="Delete egg sale" aria-label="Delete egg sale"
                        className="p-1.5 rounded-lg bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-900/40 dark:text-red-300 cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      {o.orderStatus === 'Pending' && (
                        <button
                          type="button"
                          onClick={() => handleAction(() => confirmWholesaleOrder(o.id))}
                          title="Confirm Sale & Reserve Stock"
                          className="px-2 py-1 rounded-lg bg-gold-400 text-brand-900 text-[10px] font-bold hover:bg-gold-500 cursor-pointer flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Confirm
                        </button>
                      )}

                      {(o.orderStatus === 'Confirmed' ||
                        o.orderStatus === 'Preparing' ||
                        o.orderStatus === 'Ready for Delivery') && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleAction(() => deliverWholesaleOrder(o.id))}
                            title="Complete Sale & Deduct Stock"
                            className="px-2 py-1 rounded-lg bg-green-600 text-white text-[10px] font-bold hover:bg-green-700 cursor-pointer flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Complete Sale
                          </button>
                        </>
                      )}

                      {o.orderStatus !== 'Delivered' && o.orderStatus !== 'Cancelled' && (
                        <button
                          type="button"
                          onClick={async () => { if (await confirmAction('Cancel ' + o.invoiceNumber + '?')) void handleAction(() => cancelWholesaleOrder(o.id)); }}
                          title="Cancel Order"
                          className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Egg Sale Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="bg-white w-full max-w-3xl rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto text-xs"
          >
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-base font-extrabold text-gray-900">{editingOrder ? 'Edit Egg Sale' : 'Record Egg Sale'}</h3>
              <button type="button" onClick={() => setIsCreateOpen(false)}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Registered Shop *</label>
                <select
                  required
                  disabled={editingOrder !== null}
                  value={shopId}
                  onChange={(e) => setShopId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-semibold"
                >
                  <option value="">-- Select Shop --</option>
                  {shops
                    .filter((s) => s.status === 'Active' || s.id === editingOrder?.shopId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.shopName} ({s.city}) — {s.paymentTerms}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Expected Delivery Date</label>
                <input
                  type="date"
                  value={expectedDeliveryDate}
                  onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
            </div>

            {editingOrder && (
              <div>
                <label className="font-bold text-gray-700 block mb-1">Payment Due Date</label>
                <input type="date" required value={dueDate} onChange={e => setDueDate(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-xl" />
              </div>
            )}
            {financialLocked && <p className="p-3 rounded-lg bg-amber-50 text-amber-900 dark:bg-amber-900/30 dark:text-yellow-200">Completed or paid sales can only change dates and notes.</p>}
            <fieldset disabled={Boolean(financialLocked)} className="contents">
            {/* Line Item Adder */}
            <div className="p-3 rounded-xl bg-[#FFFBEB] border border-amber-200 space-y-2">
              <p className="font-bold text-gray-800">Add Eggs</p>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <select
                  value={selProdId}
                  onChange={(e) => handleSelectProduct(e.target.value)}
                  className="sm:col-span-2 px-3 py-2 bg-white border border-gray-200 rounded-xl"
                >
                  <option value="">-- Select Egg Product --</option>
                  {activeProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({settings.currency} {p.wholesalePrice}/{p.unit})
                    </option>
                  ))}
                </select>

                <select
                  value={selUnit}
                  onChange={(e) => setSelUnit(e.target.value as SellingUnit)}
                  className="px-3 py-2 bg-white border border-gray-200 rounded-xl"
                >
                  {(selectedProd ? (selectedProd.allowedSellingUnits?.length ? selectedProd.allowedSellingUnits : [selectedProd.unit]) : ['Piece', 'Dozen', 'Tray']).map(
                    (u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ),
                  )}
                </select>

                <div className="flex gap-1.5">
                  <input
                    type="number"
                    step={1}
                    min={1}
                    value={selQty}
                    onChange={(e) => setSelQty(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 bg-white border border-gray-200 rounded-xl font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleAddLineItem}
                    className="px-3 py-2 rounded-xl bg-brand-700 text-white font-bold shrink-0"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {items.length > 0 && (
              <table className="w-full text-left border rounded-xl overflow-hidden">
                <thead className="bg-gray-50 font-bold text-[10px] uppercase">
                  <tr>
                    <th className="p-2">Product</th>
                    <th className="p-2">Qty / Unit</th>
                    <th className="p-2">Base Stock</th>
                    <th className="p-2 text-right">Wholesale Price</th>
                    <th className="p-2 text-right">Line Total</th>
                    <th className="p-2" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="p-2 font-bold">{item.productName}</td>
                      <td className="p-2">
                        {item.quantity} {item.sellingUnit}
                      </td>
                      <td className="p-2 text-gray-500">
                        {item.baseQuantity} {item.baseUnit}
                      </td>
                      <td className="p-2 text-right font-mono">
                        {settings.currency} {item.wholesaleUnitPrice.toFixed(2)}
                      </td>
                      <td className="p-2 text-right font-mono font-bold">
                        {settings.currency} {item.lineTotal.toFixed(2)}
                      </td>
                      <td className="p-2 text-right">
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((i) => i.id !== item.id))}
                          className="text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            </fieldset>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Delivery Charge</label>
                <input
                  type="number"
                  min={0}
                  disabled={Boolean(financialLocked)}
                  value={deliveryCharge}
                  onChange={(e) => setDeliveryCharge(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Discount</label>
                <input
                  type="number"
                  min={0}
                  disabled={Boolean(financialLocked)}
                  value={discount}
                  onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
            </div>

            {formError && <p className="text-red-600 font-bold">{formError}</p>}

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-brand-700 text-white font-bold hover:bg-brand-800"
              >
                {editingOrder ? 'Save Changes' : 'Record Egg Sale'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* A4 Invoice / Delivery Note Modal */}
      {viewingOrder && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-3 bg-brand-900 text-white flex items-center justify-between">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPrintMode('invoice')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold ${
                    printMode === 'invoice' ? 'bg-gold-400 text-brand-900' : 'bg-white/10'
                  }`}
                >
                  Egg Sales Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode('delivery')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold ${
                    printMode === 'delivery' ? 'bg-gold-400 text-brand-900' : 'bg-white/10'
                  }`}
                >
                  Delivery Note
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-white text-brand-900 text-xs font-bold flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button type="button" onClick={() => setViewingOrder(null)}>
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto text-xs space-y-4">
              <div className="flex justify-between items-start border-b pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-brand-700">{settings.storeName}</h2>
                  <p className="text-gray-500">{settings.address}</p>
                  <p className="text-gray-500">{settings.phone}</p>
                </div>
                <div className="text-right">
                  <h3 className="text-base font-extrabold uppercase text-gray-900">
                    {printMode === 'invoice' ? 'EGG SALES INVOICE' : 'DELIVERY NOTE'}
                  </h3>
                  <p className="font-mono font-bold text-brand-700">{viewingOrder.invoiceNumber}</p>
                  <p>Date: {viewingOrder.orderDate}</p>
                  {printMode === 'invoice' && <p>Due Date: {viewingOrder.dueDate}</p>}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-gray-50 border">
                <p className="font-bold text-gray-900">Bill / Deliver To: {viewingOrder.shopName}</p>
                <p className="text-gray-600">
                  Owner: {viewingOrder.ownerName} • Phone: {viewingOrder.shopPhone}
                </p>
                <p className="text-gray-600">{viewingOrder.shopAddress}</p>
              </div>

              <table className="w-full text-left border">
                <thead className="bg-gray-50 font-bold text-[10px] uppercase">
                  <tr>
                    <th className="p-2 border-b">Product</th>
                    <th className="p-2 border-b text-right">Quantity</th>
                    <th className="p-2 border-b text-right">Base Units</th>
                    {printMode === 'invoice' && (
                      <>
                        <th className="p-2 border-b text-right">Unit Price</th>
                        <th className="p-2 border-b text-right">Total</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {viewingOrder.items.map((item) => (
                    <tr key={item.id}>
                      <td className="p-2 font-semibold">{item.productName}</td>
                      <td className="p-2 text-right">
                        {item.quantity} {item.sellingUnit}
                      </td>
                      <td className="p-2 text-right text-gray-500">
                        {item.baseQuantity} {item.baseUnit}
                      </td>
                      {printMode === 'invoice' && (
                        <>
                          <td className="p-2 text-right font-mono">
                            {settings.currency} {item.wholesaleUnitPrice.toFixed(2)}
                          </td>
                          <td className="p-2 text-right font-mono font-bold">
                            {settings.currency} {item.lineTotal.toFixed(2)}
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>

              {printMode === 'invoice' && (
                <div className="flex justify-end">
                  <div className="w-64 space-y-1 text-right">
                    <div className="flex justify-between">
                      <span>Subtotal:</span>
                      <span className="font-mono">{settings.currency} {viewingOrder.subtotal.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Delivery Charge:</span>
                      <span className="font-mono">{settings.currency} {viewingOrder.deliveryCharge.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-extrabold text-sm border-t pt-1">
                      <span>Grand Total:</span>
                      <span className="font-mono text-brand-700">
                        {settings.currency} {viewingOrder.grandTotal.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between text-green-700">
                      <span>Paid Amount:</span>
                      <span className="font-mono">{settings.currency} {viewingOrder.paidAmount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-brand-700">
                      <span>Outstanding:</span>
                      <span className="font-mono">{settings.currency} {viewingOrder.outstandingAmount.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
