import {confirmAction,alertError} from '../../lib/alerts';
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Plus,
  Search,
  Download,
  X, Pencil, Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SellingUnit, WastageReason, StockWastage } from '../../types';
import { formatStockQty } from '../../services/inventoryService';
import { exportReportExcel } from '../../utils/reportExport';

const WASTAGE_REASONS: WastageReason[] = [
  'Broken Eggs',
  'Expired Chicken',
  'Spoiled Chicken',
  'Damaged Packaging',
  'Storage Damage',
  'Handling Damage',
  'Weight Loss',
  'Other',
];

export const StockWastageView: React.FC = () => {
  const {
    wastageRecords,
    products,
    categories,
    stockBatches,
    recordWastage, correctWastage, currentUser,
    settings,
  } = useApp();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [reasonFilter, setReasonFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [productId, setProductId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [quantity, setQuantity] = useState<number>(1);
  const [unit, setUnit] = useState<SellingUnit>('kg');
  const [reason, setReason] = useState<WastageReason>('Broken Eggs');
  const [recordedDate, setRecordedDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [editing,setEditing]=useState<StockWastage|null>(null);
  const [correctionReason,setCorrectionReason]=useState('');
  const [busy,setBusy]=useState(false);
  const openNew=()=>{setEditing(null);setProductId('');setBatchNumber('');setQuantity(1);setNotes('');setCorrectionReason('');setFormError('');setIsModalOpen(true)};
  const openEdit=(w:StockWastage)=>{setEditing(w);setProductId(w.productId);setBatchNumber(w.batchNumber||'');setQuantity(w.quantity);setUnit(w.unit);setReason(w.reason);setRecordedDate(w.recordedDate);setNotes(w.notes||'');setCorrectionReason('');setFormError('');setIsModalOpen(true)};
  const remove=async(w:StockWastage)=>{
    if(busy)return;
    const {value:reason,isConfirmed}=await (await import('sweetalert2')).default.fire({title:'Reverse wastage record?',text:'Only reverse an incorrect record if the stock is physically available again. An audit movement will be retained.',input:'textarea',inputLabel:'Correction reason',inputValidator:value=>value.trim()?undefined:'Enter a reason.',showCancelButton:true,confirmButtonText:'Reverse & delete',confirmButtonColor:'#be2026',focusCancel:true});
    if(!isConfirmed)return;
    setBusy(true);try{await correctWastage(w.id,null,reason||'')}catch(e){setFormError(e instanceof Error?e.message:'Unable to reverse wastage.')}finally{setBusy(false)}
  };

  const canonicalProducts = useMemo(
    () => products.filter((p) => !p.linkedStockProductId),
    [products],
  );

  const filteredRecords = useMemo(() => {
    const q = search.toLowerCase().trim();
    return wastageRecords.filter((w) => {
      if (categoryFilter !== 'All' && w.category !== categoryFilter) return false;
      if (reasonFilter !== 'All' && w.reason !== reasonFilter) return false;
      if (dateFilter && w.recordedDate !== dateFilter) return false;
      if (!q) return true;
      return (
        w.productName.toLowerCase().includes(q) ||
        w.reason.toLowerCase().includes(q) ||
        (w.batchNumber || '').toLowerCase().includes(q)
      );
    });
  }, [wastageRecords, categoryFilter, reasonFilter, dateFilter, search]);

  const totalLoss = useMemo(
    () => filteredRecords.reduce((sum, w) => sum + Number(w.totalLossValue || 0), 0),
    [filteredRecords],
  );

  const handleSelectProduct = (id: string) => {
    setProductId(id);
    const prod = canonicalProducts.find((p) => p.id === id);
    if (prod) {
      setUnit(prod.unit);
      if (prod.unit === 'Piece') setReason('Broken Eggs');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(busy)return;
    setFormError('');
    if (!productId || quantity <= 0) {
      setFormError('Select a product and enter a valid quantity.');
      return;
    }
    if(editing&&!correctionReason.trim()){setFormError('Enter a correction reason.');return;}
    if(editing&&!(await confirmAction('Confirm the actual physical stock matches this correction. An audit movement will be retained.','Correct wastage')))return;
    setBusy(true);
    try {
      if(editing)await correctWastage(editing.id,{quantity,reason,recordedDate,notes:notes.trim()||undefined},correctionReason);
      else await recordWastage({
        productId,
        batchNumber: batchNumber || undefined,
        quantity,
        unit,
        reason,
        recordedDate,
        notes: notes.trim() || undefined,
      });
      setIsModalOpen(false);
      setProductId('');
      setBatchNumber('');
      setQuantity(1);
      setNotes('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to record wastage.');
    }finally{setBusy(false)}
  };

  const handleExport = () => {
    exportReportExcel({
      reportName: 'Prem_Farm_Stock_Wastage',
      storeName: settings.storeName,
      period: dateFilter || 'All Dates',
      currency: settings.currency,
      columns: [
        { key: 'date', label: 'Date' },
        { key: 'product', label: 'Product' },
        { key: 'category', label: 'Category' },
        { key: 'qty', label: 'Quantity' },
        { key: 'baseQty', label: 'Base Stock Deducted' },
        { key: 'reason', label: 'Reason' },
        { key: 'loss', label: 'Loss Value' },
        { key: 'by', label: 'Recorded By' },
      ],
      rows: filteredRecords.map((w) => ({
        date: w.recordedDate,
        product: w.productName,
        category: w.category,
        qty: `${w.quantity} ${w.unit}`,
        baseQty: `${w.baseQuantity} ${w.baseUnit}`,
        reason: w.reason,
        loss: w.totalLossValue,
        by: w.recordedBy,
      })),
    });
  };

  const selectedProduct = canonicalProducts.find((p) => p.id === productId);
  const productBatches = stockBatches.filter((b) => b.productId === productId && b.remainingQuantity > 0);

  return (
    <div className="p-6 space-y-5 bg-[#FFFBEB] min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <AlertTriangle className="w-6 h-6 text-brand-700" />
            Stock Wastage &amp; Damage
          </h1>
          <p className="text-xs text-gray-600 mt-0.5">
            Record broken eggs, spoiled or expired chicken, and track inventory loss value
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
            <Plus className="w-4 h-4" /> Record Wastage
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-200">
          <p className="text-xs text-gray-500 font-semibold">Filtered Wastage Records</p>
          <p className="text-xl font-extrabold text-gray-900 mt-1">{filteredRecords.length}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200">
          <p className="text-xs text-gray-500 font-semibold">Total Financial Loss Value</p>
          <p className="text-xl font-extrabold font-mono text-brand-700 mt-1">
            {settings.currency} {totalLoss.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-gray-200 flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-50">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product, batch or reason..."
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
            />
          </div>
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
            value={reasonFilter}
            onChange={(e) => setReasonFilter(e.target.value)}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold"
          >
            <option value="All">All Reasons</option>
            {WASTAGE_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px] border-b">
              <tr>
                <th className="p-3">Date</th>
                <th className="p-3">Product</th>
                <th className="p-3">Batch</th>
                <th className="p-3 text-right">Quantity</th>
                <th className="p-3">Reason</th>
                <th className="p-3 text-right">Cost / Unit</th>
                <th className="p-3 text-right">Loss Value</th>
                <th className="p-3">Recorded By</th>{currentUser?.role==='Admin'&&<th className="p-3">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredRecords.map((w) => (
                <tr key={w.id} className="hover:bg-amber-50/40">
                  <td className="p-3">{w.recordedDate}</td>
                  <td className="p-3">
                    <p className="font-bold text-gray-900">{w.productName}</p>
                    <p className="text-[10px] text-gray-500">{w.category}</p>
                  </td>
                  <td className="p-3 font-mono">{w.batchNumber || '-'}</td>
                  <td className="p-3 text-right font-mono font-bold">
                    {w.quantity} {w.unit}{' '}
                    {w.unit !== w.baseUnit && (
                      <span className="text-[10px] text-gray-500">
                        ({formatStockQty(w.baseQuantity, w.baseUnit)})
                      </span>
                    )}
                  </td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">
                      {w.reason}
                    </span>
                  </td>
                  <td className="p-3 text-right font-mono">
                    {settings.currency} {w.purchaseCost.toFixed(2)}
                  </td>
                  <td className="p-3 text-right font-mono font-bold text-brand-700">
                    {settings.currency} {w.totalLossValue.toFixed(2)}
                  </td>
                  <td className="p-3">{w.recordedBy}</td>{currentUser?.role==='Admin'&&<td className="p-3"><div className="flex items-center gap-2"><button type="button" disabled={busy} className="pf-btn secondary mini" onClick={()=>openEdit(w)}><Pencil size={14}/> Edit</button><button type="button" disabled={busy} className="pf-btn danger mini" onClick={()=>void remove(w)}><Trash2 size={14}/> Delete</button></div></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Wastage Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white w-full max-w-md rounded-2xl p-6 space-y-3.5 shadow-2xl text-xs"
          >
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-sm font-extrabold text-gray-900">{editing?'Edit stock wastage':'Record Stock Wastage'}</h3>
              <button type="button" onClick={() => setIsModalOpen(false)}>
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>

            <div>
              <label className="font-bold text-gray-700 block mb-1">Product *</label>
              <select
                required
                disabled={!!editing||busy}
                value={productId}
                onChange={(e) => handleSelectProduct(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl font-semibold"
              >
                <option value="">-- Select Product --</option>
                {canonicalProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Stock: {formatStockQty(p.stock, p.unit)})
                  </option>
                ))}
              </select>
            </div>

            {productBatches.length > 0 && (
              <div>
                <label className="font-bold text-gray-700 block mb-1">Batch (Optional)</label>
                <select
                  disabled={!!editing||busy}
                  value={batchNumber}
                  onChange={(e) => setBatchNumber(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                >
                  <option value="">Auto (FEFO)</option>
                  {productBatches.map((b) => (
                    <option key={b.id} value={b.batchNumber}>
                      {b.batchNumber} (Rem: {formatStockQty(b.remainingQuantity, b.unit)}, Exp:{' '}
                      {b.expiryDate || '-'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Unit</label>
                <select
                  disabled={!!editing||busy}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as SellingUnit)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                >
                  {(selectedProduct?.allowedSellingUnits || ['kg', 'Piece', 'Tray', 'Pack']).map(
                    (u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Quantity *</label>
                <input
                  type="number"
                  step={unit === 'kg' ? '0.001' : '1'}
                  min={unit === 'kg' ? '0.001' : '1'}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Reason *</label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value as WastageReason)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                >
                  {WASTAGE_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Date *</label>
                <input
                  type="date"
                  required
                  value={recordedDate}
                  onChange={(e) => setRecordedDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-gray-700 block mb-1">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Details of damage or spoilage..."
                className="w-full px-3 py-2 border border-gray-200 rounded-xl"
              />
            </div>

            {editing&&<label className="block font-bold">Correction reason<input required value={correctionReason} onChange={e=>setCorrectionReason(e.target.value)} className="w-full px-3 py-2 border rounded-xl" placeholder="Why is this record incorrect?"/></label>}
            {formError && <p className="text-red-600 font-bold">{formError}</p>}

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit" disabled={busy}
                className="px-5 py-2 rounded-xl bg-brand-700 text-white font-bold hover:bg-brand-800"
              >
                Record Wastage
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
