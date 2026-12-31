import {confirmAction,alertError} from '../../lib/alerts';
import React, { useMemo, useState } from 'react';
import {
  ShoppingCart,
  Plus,
  Search,
  PackagePlus,
  Eye,
  XCircle,
  Printer,
  Download,
  X,
  Trash2,
  Pencil,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getUnitFactorToBase } from '../../services/inventoryService';
import {
  PurchaseItem,
  PurchaseStatus,
  SellingUnit,
  ShopPaymentMethod,
  SupplierPurchase,
} from '../../types';
import { exportReportExcel } from '../../utils/reportExport';

export const PurchasesView: React.FC = () => {
  const {
    purchases,
    suppliers,
    products,
    createPurchase,
    editPurchase,
    deletePurchase,
    supplierPayments,
    receivePurchaseStock,
    cancelPurchase,
    settings,
    currentUser,
  } = useApp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<SupplierPurchase | null>(null);
  const [dueDate, setDueDate] = useState('');
  const financialLocked = editingPurchase !== null && (
    !['Draft', 'Ordered'].includes(editingPurchase.purchaseStatus) ||
    editingPurchase.items.some(i => i.receivedQuantity > 0 || i.receivedBaseQuantity > 0) ||
    editingPurchase.paidAmount > 0 ||
    supplierPayments.some(p => p.allocations.some(a => a.purchaseId === editingPurchase.id))
  );
  const [receivingPurchase, setReceivingPurchase] = useState<SupplierPurchase | null>(null);
  const [receiveQtyMap, setReceiveQtyMap] = useState<Record<string, number>>({});
  const [viewingPurchase, setViewingPurchase] = useState<SupplierPurchase | null>(null);

  // Create form
  const [supplierId, setSupplierId] = useState('');
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [purchaseStatus, setPurchaseStatus] = useState<PurchaseStatus>('Ordered');
  const [transportCharge, setTransportCharge] = useState<number>(0);
  const [additionalCharges, setAdditionalCharges] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<ShopPaymentMethod>('Bank Transfer');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<PurchaseItem[]>([]);

  // Line item builder
  const [selProdId, setSelProdId] = useState('');
  const [selUnit, setSelUnit] = useState<SellingUnit>('kg');
  const [selQty, setSelQty] = useState<number>(10);
  const [selPrice, setSelPrice] = useState<number>(0);
  const [selBatch, setSelBatch] = useState(
    `BTH-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`,
  );
  const [selExpiry, setSelExpiry] = useState('');
  const [formError, setFormError] = useState('');

  const filteredPurchases = useMemo(() => {
    const q = search.toLowerCase().trim();
    return purchases.filter((p) => {
      if (statusFilter !== 'All' && p.purchaseStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        p.purchaseInvoiceNumber.toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q) ||
        (p.supplierInvoiceNumber || '').toLowerCase().includes(q)
      );
    });
  }, [purchases, search, statusFilter]);

  const canonicalProducts = useMemo(
    () => products.filter((p) => !p.linkedStockProductId),
    [products],
  );

  const handleSelectProduct = (prodId: string) => {
    setSelProdId(prodId);
    const prod = canonicalProducts.find((p) => p.id === prodId);
    if (prod) {
      const unit: SellingUnit = prod.unit === 'Piece' ? 'Tray' : prod.unit;
      setSelUnit(unit);
      const factor = getUnitFactorToBase(prod, unit);
      setSelPrice(Math.round(prod.purchasePrice * factor * 100) / 100);
    }
  };

  const handleAddLine = () => {
    const prod = canonicalProducts.find((p) => p.id === selProdId);
    if (!prod || !Number.isFinite(selQty) || selQty <= 0 || !Number.isFinite(selPrice) || selPrice < 0) {
      setFormError('Select a product and enter a valid quantity and price.');
      return;
    }
    setFormError('');
    const factor = getUnitFactorToBase(prod, selUnit);
    const baseQty = Math.round(selQty * factor * 1000) / 1000;
    const line: PurchaseItem = {
      id: `pi-${Date.now()}-${items.length}`,
      productId: prod.id,
      productName: prod.name,
      batchNumber: selBatch || `BTH-${Date.now().toString().slice(-4)}`,
      purchasedQuantity: selQty,
      receivedQuantity: purchaseStatus === 'Received' ? selQty : 0,
      purchaseUnit: selUnit,
      baseQuantity: baseQty,
      receivedBaseQuantity: purchaseStatus === 'Received' ? baseQty : 0,
      baseUnit: prod.unit,
      purchasePrice: selPrice,
      lineTotal: Math.round(selQty * selPrice * 100) / 100,
      packingDate: purchaseDate,
      expiryDate: selExpiry || undefined,
    };
    setItems((prev) => [...prev, line]);
  };

  const openNewPurchase = () => {
    setEditingPurchase(null);
    setSupplierId('');
    setSupplierInvoiceNumber('');
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setPurchaseStatus('Ordered');
    setTransportCharge(0);
    setAdditionalCharges(0);
    setPaymentMethod('Bank Transfer');
    setNotes('');
    setDueDate('');
    setItems([]);
    setSelProdId('');
    setFormError('');
    setIsCreateOpen(true);
  };

  const handleEdit = (p: SupplierPurchase) => {
    setEditingPurchase(p);
    setSupplierId(p.supplierId);
    setSupplierInvoiceNumber(p.supplierInvoiceNumber || '');
    setPurchaseDate(p.purchaseDate);
    setDueDate(p.dueDate);
    setPurchaseStatus(p.purchaseStatus);
    setTransportCharge(p.transportCharge);
    setAdditionalCharges(p.additionalCharges);
    setPaymentMethod(p.paymentMethod);
    setNotes(p.notes || '');
    setItems(p.items.map(i => ({ ...i })));
    setSelProdId('');
    setFormError('');
    setIsCreateOpen(true);
  };

  const handleDelete = async (p: SupplierPurchase) => {
    if (!(await confirmAction(`Delete purchase ${p.purchaseInvoiceNumber}? This will reverse eligible received stock and supplier balances. This cannot be undone.`))) return;
    try { await deletePurchase(p.id); }
    catch (err) { void alertError(err instanceof Error ? err.message : 'Unable to delete purchase.'); }
  };

  const handleCancel = async (p: SupplierPurchase) => {
    if (!(await confirmAction(`Cancel purchase ${p.purchaseInvoiceNumber}?`))) return;
    try { await cancelPurchase(p.id); }
    catch (err) { void alertError(err instanceof Error ? err.message : 'Unable to cancel purchase.'); }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (editingPurchase) {
      try {
        const effectiveDue = dueDate || editingPurchase.dueDate;
        if (effectiveDue < (financialLocked ? editingPurchase.purchaseDate : purchaseDate)) throw new Error('Due date cannot precede purchase date.');
        await editPurchase(editingPurchase.id, {
          supplierId, supplierInvoiceNumber, purchaseDate, dueDate: effectiveDue,
          purchaseStatus, transportCharge, additionalCharges, paymentMethod, notes, items,
        });
        setIsCreateOpen(false);
        setEditingPurchase(null);
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Unable to update purchase.');
      }
      return;
    }
    const sup = suppliers.find((s) => s.id === supplierId);
    if (!sup) {
      setFormError('Select a supplier.');
      return;
    }
    if (items.length === 0) {
      setFormError('Add at least one item.');
      return;
    }

    const subtotal = Math.round(items.reduce((s, i) => s + i.lineTotal, 0) * 100) / 100;
    const grandTotal =
      Math.round((subtotal + transportCharge + additionalCharges) * 100) / 100;
    const due = new Date(purchaseDate);
    due.setDate(due.getDate() + 14);

    try {
    await createPurchase({
      supplierId: sup.id,
      supplierName: sup.companyName,
      supplierInvoiceNumber: supplierInvoiceNumber.trim() || undefined,
      purchaseDate,
      dueDate: due.toISOString().slice(0, 10),
      receivedDate: purchaseStatus === 'Received' ? purchaseDate : undefined,
      items,
      transportCharge,
      additionalCharges,
      subtotal,
      grandTotal,
      paidAmount: 0,
      outstandingAmount: grandTotal,
      paymentMethod,
      paymentStatus: 'Unpaid',
      purchaseStatus,
      createdBy: currentUser?.name || 'Staff',
      notes: notes.trim() || undefined,
    });

    setIsCreateOpen(false);
    setItems([]);
    setSupplierId('');
    setSupplierInvoiceNumber('');
    setTransportCharge(0);
    setAdditionalCharges(0);
    setNotes('');
    } catch (err) { setFormError(err instanceof Error ? err.message : 'Unable to create purchase.'); }
  };

  const handleOpenReceive = (p: SupplierPurchase) => {
    setReceivingPurchase(p);
    const defaults: Record<string, number> = {};
    p.items.forEach((i) => {
      defaults[i.id] = Math.max(0, i.purchasedQuantity - i.receivedQuantity);
    });
    setReceiveQtyMap(defaults);
  };

  const handleReceiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receivingPurchase) return;
    try {
      await receivePurchaseStock(receivingPurchase.id, receiveQtyMap);
      setReceivingPurchase(null);
    } catch (err) {
      void alertError(err instanceof Error ? err.message : 'Unable to receive stock.');
    }
  };

  const handleExport = () => {
    exportReportExcel({
      reportName: 'Prem_Farm_Supplier_Purchases',
      storeName: settings.storeName,
      period: new Date().toISOString().slice(0, 10),
      currency: settings.currency,
      columns: [
        { key: 'invoice', label: 'Purchase Invoice #' },
        { key: 'supplier', label: 'Supplier' },
        { key: 'date', label: 'Purchase Date' },
        { key: 'total', label: 'Grand Total' },
        { key: 'paid', label: 'Paid' },
        { key: 'outstanding', label: 'Outstanding' },
        { key: 'paymentStatus', label: 'Payment Status' },
        { key: 'status', label: 'Purchase Status' },
      ],
      rows: filteredPurchases.map((p) => ({
        invoice: p.purchaseInvoiceNumber,
        supplier: p.supplierName,
        date: p.purchaseDate,
        total: p.grandTotal,
        paid: p.paidAmount,
        outstanding: p.outstandingAmount,
        paymentStatus: p.paymentStatus,
        status: p.purchaseStatus,
      })),
    });
  };

  return (
    <div className="p-6 space-y-5 bg-[#FFFBEB] min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <ShoppingCart className="w-6 h-6 text-brand-700" />
            Supplier Purchases
          </h1>
          <p className="text-xs text-gray-600 mt-0.5">
            Record chicken and egg purchases from farms and receive stock into batches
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
            onClick={openNewPurchase}
            className="px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-bold hover:bg-brand-800 flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" /> New Purchase
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3 items-center justify-between">
          <div className="relative flex-1 min-w-55">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search purchase invoice or supplier..."
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold"
          >
            <option value="All">All Statuses</option>
            <option value="Draft">Draft</option>
            <option value="Ordered">Ordered</option>
            <option value="Partially Received">Partially Received</option>
            <option value="Received">Received</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px] border-b">
              <tr>
                <th className="p-3">Purchase #</th>
                <th className="p-3">Supplier</th>
                <th className="p-3">Date / Due</th>
                <th className="p-3 text-right">Grand Total</th>
                <th className="p-3 text-right">Paid</th>
                <th className="p-3 text-right">Payable</th>
                <th className="p-3">Payment</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredPurchases.map((p) => (
                <tr key={p.id} className="hover:bg-amber-50/40">
                  <td className="p-3">
                    <p className="font-mono font-bold text-gray-900">{p.purchaseInvoiceNumber}</p>
                    {p.supplierInvoiceNumber && (
                      <p className="text-[10px] text-gray-500">Ref: {p.supplierInvoiceNumber}</p>
                    )}
                  </td>
                  <td className="p-3 font-bold">{p.supplierName}</td>
                  <td className="p-3">
                    <p>{p.purchaseDate}</p>
                    <p className="text-[10px] text-gray-500">Due: {p.dueDate}</p>
                  </td>
                  <td className="p-3 text-right font-mono font-bold">
                    {settings.currency} {p.grandTotal.toLocaleString()}
                  </td>
                  <td className="p-3 text-right font-mono text-green-700">
                    {settings.currency} {p.paidAmount.toLocaleString()}
                  </td>
                  <td className="p-3 text-right font-mono font-bold text-brand-700">
                    {settings.currency} {p.outstandingAmount.toLocaleString()}
                  </td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        p.paymentStatus === 'Paid'
                          ? 'bg-green-100 text-green-700'
                          : p.paymentStatus === 'Partially Paid'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {p.paymentStatus}
                    </span>
                  </td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        p.purchaseStatus === 'Received'
                          ? 'bg-green-100 text-green-700'
                          : p.purchaseStatus === 'Cancelled'
                          ? 'bg-gray-200 text-gray-600'
                          : 'bg-yellow-100 text-yellow-900'
                      }`}
                    >
                      {p.purchaseStatus}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setViewingPurchase(p)}
                        className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      {p.purchaseStatus !== 'Cancelled' && (
                        <button type="button" onClick={() => handleEdit(p)} title="Edit purchase" aria-label="Edit purchase"
                          className="p-1.5 rounded-lg bg-amber-100 text-amber-900 hover:bg-amber-200 cursor-pointer">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button type="button" onClick={() => handleDelete(p)} title="Delete purchase" aria-label="Delete purchase"
                        className="p-1.5 rounded-lg bg-red-100 text-red-700 hover:bg-red-200 cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      {(p.purchaseStatus === 'Ordered' ||
                        p.purchaseStatus === 'Partially Received' ||
                        p.purchaseStatus === 'Draft') && (
                        <button
                          type="button"
                          onClick={() => handleOpenReceive(p)}
                          className="px-2 py-1 rounded-lg bg-green-600 text-white text-[10px] font-bold hover:bg-green-700 flex items-center gap-1 cursor-pointer"
                        >
                          <PackagePlus className="w-3 h-3" /> Receive
                        </button>
                      )}

                      {(p.purchaseStatus === 'Draft' || p.purchaseStatus === 'Ordered') && (
                        <button
                          type="button"
                          onClick={() => handleCancel(p)}
                          title="Cancel purchase"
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

      {/* Create Purchase Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="bg-white w-full max-w-3xl rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto text-xs"
          >
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-base font-extrabold text-gray-900">{editingPurchase ? 'Edit Supplier Purchase' : 'Create Supplier Purchase'}</h3>
              <button type="button" onClick={() => setIsCreateOpen(false)}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            {financialLocked && (
              <p className="p-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900">
                Stock or payments have been posted. Only invoice reference, due date and notes can be edited.
              </p>
            )}
            {editingPurchase && (
              <div>
                <label className="font-bold text-gray-700 block mb-1">Due Date</label>
                <input type="date" required value={dueDate} onChange={e => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl" />
              </div>
            )}
            <fieldset disabled={financialLocked} className="contents">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="font-bold text-gray-700 block mb-1">Supplier *</label>
                <select
                  required
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-semibold"
                >
                  <option value="">-- Select Supplier --</option>
                  {suppliers
                    .filter((s) => s.status === 'Active' || s.id === editingPurchase?.supplierId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.companyName} ({s.supplierType})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Purchase Date</label>
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Initial Status</label>
                <select
                  value={purchaseStatus}
                  onChange={(e) => setPurchaseStatus(e.target.value as PurchaseStatus)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-semibold"
                >
                  <option value="Draft">Draft (No Stock Added)</option>
                  <option value="Ordered">Ordered (No Stock Added)</option>
                                    {!editingPurchase && <option value="Received">Received Immediately (+Stock)</option>}
                  {financialLocked && purchaseStatus !== 'Draft' && purchaseStatus !== 'Ordered' &&
                    <option value={purchaseStatus}>{purchaseStatus}</option>}
                </select>
              </div>
            </div>

            {/* Item Adder */}
            <div className="p-3 rounded-xl bg-[#FFFBEB] border border-amber-200 space-y-2">
              <p className="font-bold text-gray-800">Add Purchase Items</p>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                <select
                  value={selProdId}
                  onChange={(e) => handleSelectProduct(e.target.value)}
                  className="sm:col-span-2 px-2.5 py-2 bg-white border border-gray-200 rounded-xl"
                >
                  <option value="">-- Select Product --</option>
                  {canonicalProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.unit})
                    </option>
                  ))}
                </select>
                <select
                  value={selUnit}
                  onChange={(e) => setSelUnit(e.target.value as SellingUnit)}
                  className="px-2.5 py-2 bg-white border border-gray-200 rounded-xl"
                >
                  <option value="kg">kg</option>
                  <option value="Tray">Tray (30)</option>
                  <option value="Piece">Piece</option>
                  <option value="Pack">Pack</option>
                </select>
                <input
                  type="number"
                  step={selUnit === 'kg' ? '0.001' : '1'}
                  min={0.001}
                  placeholder="Qty"
                  value={selQty}
                  onChange={(e) => setSelQty(Number(e.target.value) || 0)}
                  className="px-2.5 py-2 bg-white border border-gray-200 rounded-xl font-mono"
                />
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  placeholder="Cost/Unit"
                  value={selPrice}
                  onChange={(e) => setSelPrice(Number(e.target.value) || 0)}
                  className="px-2.5 py-2 bg-white border border-gray-200 rounded-xl font-mono"
                />
                <button
                  type="button"
                  onClick={handleAddLine}
                  className="px-3 py-2 rounded-xl bg-brand-700 text-white font-bold"
                >
                  Add
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Batch Number"
                  value={selBatch}
                  onChange={(e) => setSelBatch(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg"
                />
                <input
                  type="date"
                  value={selExpiry}
                  onChange={(e) => setSelExpiry(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg"
                />
              </div>
            </div>

            {items.length > 0 && (
              <table className="w-full text-left border rounded-xl overflow-hidden">
                <thead className="bg-gray-50 font-bold text-[10px] uppercase">
                  <tr>
                    <th className="p-2">Product</th>
                    <th className="p-2">Batch</th>
                    <th className="p-2">Qty / Unit</th>
                    <th className="p-2">Base Stock</th>
                    <th className="p-2 text-right">Line Total</th>
                    <th className="p-2" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="p-2 font-bold">{item.productName}</td>
                      <td className="p-2 font-mono">{item.batchNumber}</td>
                      <td className="p-2">
                        {item.purchasedQuantity} {item.purchaseUnit}
                      </td>
                      <td className="p-2 text-gray-500">
                        {item.baseQuantity} {item.baseUnit}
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

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Supplier Invoice #</label>
                <input
                  type="text"
                  value={supplierInvoiceNumber}
                  onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Transport Charge</label>
                <input
                  type="number"
                  min={0}
                  disabled={financialLocked}
                  value={transportCharge}
                  onChange={(e) => setTransportCharge(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Additional Charges</label>
                <input
                  type="number"
                  min={0}
                  disabled={financialLocked}
                  value={additionalCharges}
                  onChange={(e) => setAdditionalCharges(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Payment Method</label>
                <select
                  disabled={financialLocked}
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as ShopPaymentMethod)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>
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
                {editingPurchase ? 'Save Changes' : 'Save Purchase'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Receive Stock Modal */}
      {receivingPurchase && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleReceiveSubmit}
            className="bg-white w-full max-w-lg rounded-2xl p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-sm font-extrabold text-gray-900">
                Receive Stock — {receivingPurchase.purchaseInvoiceNumber}
              </h3>
              <button type="button" onClick={() => setReceivingPurchase(null)}>
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>

            <div className="space-y-2.5">
              {receivingPurchase.items.map((item) => {
                const remaining = Math.max(0, item.purchasedQuantity - item.receivedQuantity);
                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-gray-200 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-bold text-gray-900">{item.productName}</p>
                      <p className="text-[11px] text-gray-500">
                        Ordered: {item.purchasedQuantity} {item.purchaseUnit} • Already Received:{' '}
                        {item.receivedQuantity} • Remaining: {remaining}
                      </p>
                    </div>
                    <input
                      type="number"
                      step={item.purchaseUnit === 'kg' ? '0.001' : '1'}
                      min={0}
                      max={remaining}
                      value={receiveQtyMap[item.id] ?? 0}
                      onChange={(e) =>
                        setReceiveQtyMap((prev) => ({
                          ...prev,
                          [item.id]: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-24 text-right px-2.5 py-1.5 border border-gray-300 rounded-lg font-mono font-bold"
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setReceivingPurchase(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-green-600 text-white font-bold hover:bg-green-700"
              >
                Confirm Stock Receipt
              </button>
            </div>
          </form>
        </div>
      )}

      {/* View Purchase Invoice Modal */}
      {viewingPurchase && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-2xl p-6 space-y-4 shadow-2xl text-xs">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-sm font-extrabold text-brand-700">
                Purchase Invoice — {viewingPurchase.purchaseInvoiceNumber}
              </h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1 rounded-lg bg-brand-700 text-white font-bold flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button type="button" onClick={() => setViewingPurchase(null)}>
                  <X className="w-4 h-4 text-gray-400" />
                </button>
              </div>
            </div>
            <div className="space-y-1">
              <p><strong>Supplier:</strong> {viewingPurchase.supplierName}</p>
              <p><strong>Date:</strong> {viewingPurchase.purchaseDate} • <strong>Due:</strong> {viewingPurchase.dueDate}</p>
              <p><strong>Status:</strong> {viewingPurchase.purchaseStatus} ({viewingPurchase.paymentStatus})</p>
            </div>
            <table className="w-full text-left border">
              <thead className="bg-gray-50 font-bold text-[10px] uppercase">
                <tr>
                  <th className="p-2">Product</th>
                  <th className="p-2">Batch</th>
                  <th className="p-2 text-right">Qty</th>
                  <th className="p-2 text-right">Cost</th>
                  <th className="p-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {viewingPurchase.items.map((i) => (
                  <tr key={i.id}>
                    <td className="p-2 font-bold">{i.productName}</td>
                    <td className="p-2 font-mono">{i.batchNumber}</td>
                    <td className="p-2 text-right">{i.purchasedQuantity} {i.purchaseUnit}</td>
                    <td className="p-2 text-right font-mono">{settings.currency} {i.purchasePrice.toFixed(2)}</td>
                    <td className="p-2 text-right font-mono font-bold">{settings.currency} {i.lineTotal.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="text-right space-y-1 font-bold">
              <p>Grand Total: {settings.currency} {viewingPurchase.grandTotal.toFixed(2)}</p>
              <p className="text-green-700">Paid: {settings.currency} {viewingPurchase.paidAmount.toFixed(2)}</p>
              <p className="text-brand-700">Outstanding: {settings.currency} {viewingPurchase.outstandingAmount.toFixed(2)}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
