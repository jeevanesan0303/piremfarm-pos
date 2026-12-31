import React, { useMemo, useState } from 'react';
import {
  PackageCheck,
  Search,
  AlertTriangle,
  Calendar,
  History,
  Layers,
  Download,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  formatStockQty,
  getAvailableStock,
  getStockStatusLabel,
} from '../../services/inventoryService';
import { exportReportExcel } from '../../utils/reportExport';
import { StockMovementType } from '../../types';

export const InventoryView: React.FC = () => {
  const {
    products,
    categories,
    stockBatches,
    stockMovements,
    recordStockAdjustment,
    settings,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'stock' | 'batches' | 'movements'>('stock');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const [adjustModalProductId, setAdjustModalProductId] = useState<string | null>(null);
  const [adjustType, setAdjustType] = useState<StockMovementType>('Stock Adjustment');
  const [adjustQty, setAdjustQty] = useState<number>(0);
  const [adjustBatch, setAdjustBatch] = useState<string>('');
  const [adjustExpiry, setAdjustExpiry] = useState<string>('');
  const [adjustReason, setAdjustReason] = useState<string>('');
  const [adjustError, setAdjustError] = useState<string>('');

  // Canonical inventory items (exclude linked egg tray aliases so stock is never double-counted)
  const canonicalProducts = useMemo(
    () => products.filter((p) => !p.linkedStockProductId),
    [products],
  );

  const filteredProducts = useMemo(() => {
    const q = search.toLowerCase().trim();
    return canonicalProducts.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      const status = getStockStatusLabel(p, products);
      if (statusFilter !== 'All' && status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.supplier || '').toLowerCase().includes(q)
      );
    });
  }, [canonicalProducts, products, categoryFilter, statusFilter, search]);

  const totalStockValue = useMemo(
    () =>
      canonicalProducts.reduce(
        (sum, p) => sum + Number(p.stock || 0) * Number(p.purchasePrice || 0),
        0,
      ),
    [canonicalProducts],
  );

  const lowOrOutCount = useMemo(
    () =>
      canonicalProducts.filter((p) => {
        const st = getStockStatusLabel(p, products);
        return st === 'Low Stock' || st === 'Out of Stock';
      }).length,
    [canonicalProducts, products],
  );

  const expiringCount = useMemo(
    () =>
      canonicalProducts.filter((p) => {
        const st = getStockStatusLabel(p, products);
        return st === 'Expiring Soon' || st === 'Expired';
      }).length,
    [canonicalProducts, products],
  );

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustModalProductId) return;
    setAdjustError('');
    if (!Number.isFinite(adjustQty) || adjustQty === 0) {
      setAdjustError('Enter a non-zero quantity.');
      return;
    }
    if (!adjustReason.trim()) {
      setAdjustError('Enter a reason for the adjustment.');
      return;
    }
    if ((adjustType === 'Supplier Purchase' || adjustType === 'Customer Return') && adjustQty < 0) {
      setAdjustError('Stock receipts and customer returns require a positive quantity.');
      return;
    }
    if (adjustType === 'Supplier Return' && adjustQty > 0) {
      setAdjustError('Supplier returns require a negative quantity.');
      return;
    }
    try {
      await recordStockAdjustment({
        productId: adjustModalProductId,
        movementType: adjustType,
        quantity: adjustQty,
        batchNumber: adjustBatch || undefined,
        expiryDate: adjustExpiry || undefined,
        reason: adjustReason.trim(),
      });
      setAdjustModalProductId(null);
      setAdjustQty(0);
      setAdjustBatch('');
      setAdjustExpiry('');
      setAdjustReason('');
    } catch (err) {
      setAdjustError(err instanceof Error ? err.message : 'Adjustment failed.');
    }
  };

  const handleExportInventory = () => {
  exportReportExcel({
    reportName: 'Prem_Farm_Inventory',
    storeName: settings.storeName,
    period: new Date().toISOString().slice(0, 10),
    currency: settings.currency,

    columns: [
      { key: 'sku', label: 'SKU' },
      { key: 'name', label: 'Product' },
      { key: 'category', label: 'Category' },
      { key: 'physical', label: 'Physical Stock' },
      { key: 'reserved', label: 'Reserved Stock' },
      { key: 'available', label: 'Available Stock' },
      { key: 'unit', label: 'Base Unit' },
      { key: 'cost', label: 'Purchase Cost' },
      { key: 'value', label: 'Stock Value' },
      { key: 'expiry', label: 'Expiry Date' },
      { key: 'status', label: 'Status' },
    ],

    rows: filteredProducts.map((p) => ({
      sku: p.sku,
      name: p.name,
      category: p.category,
      physical: p.stock,
      reserved: p.reservedStock || 0,
      available: getAvailableStock(p, products),
      unit: p.unit,
      cost: p.purchasePrice,
      value: Math.round(p.stock * p.purchasePrice * 100) / 100,
      expiry: p.expiryDate || '-',
      status: getStockStatusLabel(p, products),
    })),
  });
};

  const adjustProduct = products.find((p) => p.id === adjustModalProductId);

  return (
    <div className="p-6 space-y-5 bg-[#FFFBEB] min-h-full">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <PackageCheck className="w-6 h-6 text-brand-700" />
            Poultry &amp; Egg Inventory
          </h1>
          <p className="text-xs text-gray-600 mt-0.5">
            Unified stock tracking across chicken (kg), eggs (pieces), batches, reservations and expiry dates
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportInventory}
          className="px-4 py-2 rounded-xl bg-gold-400 text-brand-900 text-xs font-bold hover:bg-gold-500 flex items-center gap-1.5 cursor-pointer shadow-xs"
        >
          <Download className="w-4 h-4" /> Export Excel
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500">Total Stock Valuation</p>
          <p className="text-xl font-extrabold text-brand-700 font-mono mt-1">
            {settings.currency} {totalStockValue.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500">Tracked Products</p>
          <p className="text-xl font-extrabold text-gray-900 mt-1">{canonicalProducts.length}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500">Low / Out of Stock</p>
          <p className="text-xl font-extrabold text-amber-600 mt-1">{lowOrOutCount}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500">Expiring / Expired</p>
          <p className="text-xl font-extrabold text-red-600 mt-1">{expiringCount}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('stock')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'stock'
              ? 'bg-brand-700 text-white'
              : 'bg-white text-gray-700 border border-gray-200'
          }`}
        >
          <Layers className="w-4 h-4" /> Stock Overview
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('batches')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'batches'
              ? 'bg-brand-700 text-white'
              : 'bg-white text-gray-700 border border-gray-200'
          }`}
        >
          <Calendar className="w-4 h-4" /> Batches &amp; Expiry ({stockBatches.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('movements')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'movements'
              ? 'bg-brand-700 text-white'
              : 'bg-white text-gray-700 border border-gray-200'
          }`}
        >
          <History className="w-4 h-4" /> Movement Ledger ({stockMovements.length})
        </button>
      </div>

      {activeTab === 'stock' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3 items-center justify-between">
            <div className="relative flex-1 min-w-55">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search product, SKU or supplier..."
                className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold"
              >
                <option value="All">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold"
              >
                <option value="All">All Statuses</option>
                <option value="In Stock">In Stock</option>
                <option value="Low Stock">Low Stock</option>
                <option value="Out of Stock">Out of Stock</option>
                <option value="Expiring Soon">Expiring Soon</option>
                <option value="Expired">Expired</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px] border-b border-gray-200">
                <tr>
                  <th className="p-3">Product</th>
                  <th className="p-3">Category</th>
                  <th className="p-3 text-right">Physical</th>
                  <th className="p-3 text-right">Reserved</th>
                  <th className="p-3 text-right">Available</th>
                  <th className="p-3 text-right">Min Level</th>
                  <th className="p-3 text-right">Cost / Unit</th>
                  <th className="p-3 text-right">Stock Value</th>
                  <th className="p-3">Expiry</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredProducts.map((p) => {
                  const avail = getAvailableStock(p, products);
                  const status = getStockStatusLabel(p, products);
                  const val = p.stock * p.purchasePrice;
                  return (
                    <tr key={p.id} className="hover:bg-amber-50/40">
                      <td className="p-3">
                        <p className="font-bold text-gray-900">{p.name}</p>
                        <p className="text-[10px] text-gray-500">
                          {p.sku} {p.supplier ? `• ${p.supplier}` : ''}
                        </p>
                      </td>
                      <td className="p-3 text-gray-600">{p.category}</td>
                      <td className="p-3 text-right font-mono font-semibold">
                        {formatStockQty(p.stock, p.unit)}
                      </td>
                      <td className="p-3 text-right font-mono text-amber-700">
                        {formatStockQty(p.reservedStock || 0, p.unit)}
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-gray-900">
                        {formatStockQty(avail, p.unit)}
                      </td>
                      <td className="p-3 text-right font-mono text-gray-500">
                        {formatStockQty(p.lowStockAlert, p.unit)}
                      </td>
                      <td className="p-3 text-right font-mono">
                        {settings.currency} {p.purchasePrice.toFixed(2)}
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-brand-700">
                        {settings.currency} {val.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-3 text-gray-600">{p.expiryDate || '-'}</td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            status === 'In Stock'
                              ? 'bg-green-100 text-green-700'
                              : status === 'Low Stock' || status === 'Expiring Soon'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustModalProductId(p.id);
                            setAdjustType('Stock Adjustment');
                            setAdjustQty(0);
                            setAdjustBatch('');
                            setAdjustExpiry('');
                            setAdjustReason('');
                            setAdjustError('');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-brand-700 text-white text-[11px] font-bold hover:bg-brand-800 cursor-pointer"
                        >
                          Adjust
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'batches' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px] border-b border-gray-200">
              <tr>
                <th className="p-3">Batch #</th>
                <th className="p-3">Product</th>
                <th className="p-3">Supplier</th>
                <th className="p-3">Received</th>
                <th className="p-3">Expiry</th>
                <th className="p-3 text-right">Initial</th>
                <th className="p-3 text-right">Remaining</th>
                <th className="p-3 text-right">Cost/Unit</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {stockBatches.map((b) => (
                <tr key={b.id} className="hover:bg-amber-50/40">
                  <td className="p-3 font-mono font-bold text-gray-900">{b.batchNumber}</td>
                  <td className="p-3 font-semibold">{b.productName}</td>
                  <td className="p-3 text-gray-600">{b.supplierName || '-'}</td>
                  <td className="p-3">{b.receivedDate}</td>
                  <td className="p-3">{b.expiryDate || '-'}</td>
                  <td className="p-3 text-right font-mono">
                    {formatStockQty(b.initialQuantity, b.unit)}
                  </td>
                  <td className="p-3 text-right font-mono font-bold">
                    {formatStockQty(b.remainingQuantity, b.unit)}
                  </td>
                  <td className="p-3 text-right font-mono">
                    {settings.currency} {b.costPerBaseUnit.toFixed(2)}
                  </td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        b.status === 'Active'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {b.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'movements' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px] border-b border-gray-200">
              <tr>
                <th className="p-3">Date &amp; Time</th>
                <th className="p-3">Product</th>
                <th className="p-3">Type</th>
                <th className="p-3 text-right">Change</th>
                <th className="p-3 text-right">Previous</th>
                <th className="p-3 text-right">New Stock</th>
                <th className="p-3">Reference</th>
                <th className="p-3">Reason</th>
                <th className="p-3">By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {stockMovements.map((m) => (
                <tr key={m.id} className="hover:bg-amber-50/40">
                  <td className="p-3 text-gray-500">
                    {new Date(m.createdAt).toLocaleString()}
                  </td>
                  <td className="p-3 font-bold text-gray-900">{m.productName}</td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-800 text-[10px] font-bold">
                      {m.movementType}
                    </span>
                  </td>
                  <td
                    className={`p-3 text-right font-mono font-bold ${
                      m.quantity >= 0 ? 'text-green-700' : 'text-red-600'
                    }`}
                  >
                    {m.quantity >= 0 ? '+' : ''}
                    {formatStockQty(m.quantity, m.unit)}
                  </td>
                  <td className="p-3 text-right font-mono text-gray-500">
                    {formatStockQty(m.previousStock, m.unit)}
                  </td>
                  <td className="p-3 text-right font-mono font-bold">
                    {formatStockQty(m.newStock, m.unit)}
                  </td>
                  <td className="p-3 font-mono text-[11px]">{m.referenceId || '-'}</td>
                  <td className="p-3 text-gray-600">{m.reason || '-'}</td>
                  <td className="p-3 text-gray-700 font-medium">{m.performedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustModalProductId && adjustProduct && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAdjustSubmit}
            className="bg-white w-full max-w-md rounded-2xl p-5 space-y-4 shadow-2xl border border-gray-200"
          >
            <div className="flex justify-between items-center border-b pb-3">
              <div>
                <h3 className="text-sm font-bold text-gray-900">Adjust Stock: {adjustProduct.name}</h3>
                <p className="text-[11px] text-gray-500">
                  Current Physical Stock: {formatStockQty(adjustProduct.stock, adjustProduct.unit)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustModalProductId(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Movement Type</label>
              <select
                value={adjustType}
                onChange={(e) => setAdjustType(e.target.value as StockMovementType)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-semibold"
              >
                <option value="Stock Adjustment">Stock Adjustment (+/-)</option>
                <option value="Supplier Purchase">Stock In (Manual Purchase)</option>
                <option value="Customer Return">Customer Return (+)</option>
                <option value="Supplier Return">Supplier Return (-)</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">
                Quantity ({adjustProduct.unit}) — use negative for reduction
              </label>
              <input
                type="number"
                step={adjustProduct.unit === 'kg' ? '0.001' : '1'}
                required
                value={adjustQty}
                onChange={(e) => setAdjustQty(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-mono font-bold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Batch # (Optional)</label>
                <input
                  type="text"
                  value={adjustBatch}
                  onChange={(e) => setAdjustBatch(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Expiry Date (Optional)</label>
                <input
                  type="date"
                  value={adjustExpiry}
                  onChange={(e) => setAdjustExpiry(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Reason *</label>
              <input
                type="text"
                required
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="e.g., Morning scale recount"
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
              />
            </div>

            {adjustError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{adjustError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustModalProductId(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-bold hover:bg-brand-800"
              >
                Save Adjustment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
