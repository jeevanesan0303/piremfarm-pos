import {confirmAction,alertError} from '../../lib/alerts';
import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  Plus,
  Search,
  Printer,
  Eye,
  Pencil,
  Trash2,
  Download,
  AlertCircle,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  ShopPayment,
  ShopPaymentAllocation,
  ShopPaymentMethod,
} from '../../types';
import { exportReportExcel } from '../../utils/reportExport';

export const ShopPaymentsView: React.FC = () => {
  const {
    shops,
    wholesaleOrders,
    shopPayments,
    recordShopPayment,
    editShopPayment,
    deleteShopPayment,
    settings,
    currentUser,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'history' | 'outstanding' | 'overdue'>('history');
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<ShopPayment | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState<ShopPayment | null>(null);

  // Payment form
  const [shopId, setShopId] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<ShopPaymentMethod>('Cash');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const todayStr = new Date().toISOString().slice(0, 10);

  const outstandingInvoices = useMemo(
    () =>
      wholesaleOrders.filter(
        (o) => o.orderStatus !== 'Cancelled' && o.outstandingAmount > 0,
      ),
    [wholesaleOrders],
  );

  const overdueInvoices = useMemo(
    () => outstandingInvoices.filter((o) => o.dueDate < todayStr),
    [outstandingInvoices, todayStr],
  );

  const shopUnpaidInvoices = useMemo(
    () => wholesaleOrders.flatMap(o => {
      if (o.shopId !== shopId || o.orderStatus === 'Cancelled') return [];
      const old = editingPayment?.allocations.filter(a => a.wholesaleOrderId === o.id)
        .reduce((sum, a) => sum + a.allocatedAmount, 0) ?? 0;
      const outstandingAmount = Math.round((o.outstandingAmount + old) * 100) / 100;
      return outstandingAmount > 0 ? [{ ...o, outstandingAmount }] : [];
    }),
    [wholesaleOrders, shopId, editingPayment],
  );

  const shopBalance = Math.round(shopUnpaidInvoices.reduce((sum, inv) => sum + inv.outstandingAmount, 0) * 100) / 100;
  const totalAllocated = Math.round(paymentAmount * 100) / 100;

  const filteredPayments = useMemo(() => {
    const q = search.toLowerCase().trim();
    return shopPayments.filter(
      (p) =>
        !q ||
        p.receiptNumber.toLowerCase().includes(q) ||
        p.shopName.toLowerCase().includes(q),
    );
  }, [shopPayments, search]);

  const openPayment = (id = '', amount = 0) => {
    setEditingPayment(null);
    setShopId(id);
    setPaymentAmount(amount);
    setPaymentDate(todayStr);
    setPaymentMethod('Cash');
    setReferenceNumber('');
    setNotes('');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleEdit = (payment: ShopPayment) => {
    if (payment.notes?.startsWith('POS Wholesale payment (')) {
      void alertError('Correct this payment through its original POS transaction.'); return;
    }
    setEditingPayment(payment); setShopId(payment.shopId); setPaymentAmount(payment.paymentAmount);
    setPaymentDate(payment.paymentDate); setPaymentMethod(payment.paymentMethod);
    setReferenceNumber(payment.referenceNumber || ''); setNotes(payment.notes || '');
    setFormError(''); setIsModalOpen(true);
  };
  const handleDelete = async (payment: ShopPayment) => {
    if (!(await confirmAction(`Delete receipt ${payment.receiptNumber}? The invoice and shop balance will be restored.`))) return;
    try { await deleteShopPayment(payment.id); }
    catch (err) { void alertError(err instanceof Error ? err.message : 'Unable to delete payment.'); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError('');
    const shop = shops.find((s) => s.id === shopId);
    if (!shop) { setFormError('Select a registered shop.'); return; }
    if (!Number.isFinite(totalAllocated) || totalAllocated <= 0 || totalAllocated > shopBalance) {
      setFormError('Enter a payment greater than zero and no more than the outstanding balance.');
      return;
    }
    const allocations: ShopPaymentAllocation[] = [];
    let remaining = Math.round(totalAllocated * 100);
    const invoices = [...shopUnpaidInvoices].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.orderDate.localeCompare(b.orderDate));
    // Keep existing invoice allocations first; only allocate extra to other invoices.
    if (editingPayment) {
      for (const original of editingPayment.allocations) {
        const inv = invoices.find(i => i.id === original.wholesaleOrderId);
        if (!inv) { setFormError('An original invoice is missing.'); return; }
        const existing = allocations.find(a => a.wholesaleOrderId === inv.id);
        const capacity = Math.round((inv.outstandingAmount - (existing?.allocatedAmount ?? 0)) * 100);
        const cents = Math.min(remaining, Math.round(original.allocatedAmount * 100), capacity);
        if (cents <= 0) continue;
        if (existing) existing.allocatedAmount += cents / 100;
        else allocations.push({ wholesaleOrderId: inv.id, invoiceNumber: inv.invoiceNumber, allocatedAmount: cents / 100 });
        remaining -= cents;
      }
    }
    for (const inv of invoices) {
      const existing = allocations.find(a => a.wholesaleOrderId === inv.id);
      const cents = Math.min(remaining, Math.round((inv.outstandingAmount - (existing?.allocatedAmount ?? 0)) * 100));
      if (cents <= 0) continue;
      if (existing) existing.allocatedAmount = Math.round((existing.allocatedAmount + cents / 100) * 100) / 100;
      else allocations.push({ wholesaleOrderId: inv.id, invoiceNumber: inv.invoiceNumber, allocatedAmount: cents / 100 });
      remaining -= cents;
    }
    if (remaining !== 0) { setFormError('The balance has changed. Please check the amount.'); return; }
    setSaving(true);
    try {
      const payment: Omit<ShopPayment, 'id' | 'receiptNumber' | 'createdAt'> = {
        shopId: shop.id, shopName: shop.shopName, allocations, paymentDate,
        paymentAmount: totalAllocated, paymentMethod,
        referenceNumber: referenceNumber.trim() || undefined,
        receivedBy: editingPayment?.receivedBy || currentUser?.name || 'Staff', notes: notes.trim() || undefined,
      };
      if (editingPayment) await editShopPayment(editingPayment.id, payment);
      else await recordShopPayment(payment);
      setEditingPayment(null);
      setIsModalOpen(false);
      setActiveTab('history');
      setPaymentAmount(0);
      setShopId('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save payment.');
    } finally { setSaving(false); }
  };

  const handleExport = () => {
    exportReportExcel({
      reportName: 'Prem_Farm_Shop_Payments',
      storeName: settings.storeName,
      period: todayStr,
      currency: settings.currency,
      columns: [
        { key: 'receipt', label: 'Receipt #' },
        { key: 'shop', label: 'Shop Name' },
        { key: 'date', label: 'Payment Date' },
        { key: 'method', label: 'Method' },
        { key: 'amount', label: 'Amount' },
        { key: 'receivedBy', label: 'Received By' },
      ],
      rows: filteredPayments.map((p) => ({
        receipt: p.receiptNumber,
        shop: p.shopName,
        date: p.paymentDate,
        method: p.paymentMethod,
        amount: p.paymentAmount,
        receivedBy: p.receivedBy,
      })),
    });
  };

  return (
    <div className="p-6 space-y-5 bg-[#FFFBEB] dark:bg-[#181211] dark:text-[#FFF8E7] min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 dark:text-[#FFF8E7] flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-brand-700 dark:text-red-300" />
            Shop Payments
          </h1>
          <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
            Collect payments for egg sales and track outstanding shop balances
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
            onClick={() => openPayment()}
            className="px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-bold hover:bg-brand-800 flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" /> Record Shop Payment
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 dark:border-[#493737] pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            activeTab === 'history'
              ? 'bg-brand-700 text-white'
              : 'bg-white text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-[#493737]'
          }`}
        >
          Payment History ({shopPayments.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('outstanding')}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            activeTab === 'outstanding'
              ? 'bg-brand-700 text-white'
              : 'bg-white text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-[#493737]'
          }`}
        >
          Outstanding Invoices ({outstandingInvoices.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('overdue')}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            activeTab === 'overdue'
              ? 'bg-brand-700 text-white'
              : 'bg-white text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-[#493737]'
          }`}
        >
          Overdue Invoices ({overdueInvoices.length})
        </button>
      </div>

      {activeTab === 'history' && (
        <div className="bg-white dark:bg-[#261B1B] rounded-2xl border border-gray-200 dark:border-[#493737] shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-gray-200 dark:border-[#493737]">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search receipt # or shop..."
                className="w-full pl-9 pr-3 py-2 bg-gray-50 dark:bg-[#302323] border border-gray-200 dark:border-[#493737] rounded-xl text-xs"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 dark:bg-[#302323] text-gray-600 dark:text-gray-300 font-bold uppercase text-[10px] border-b">
                <tr>
                  <th className="p-3">Receipt #</th>
                  <th className="p-3">Shop</th>
                  <th className="p-3">Date</th>
                  <th className="p-3">Method &amp; Ref</th>
                  <th className="p-3">Settled Invoices</th>
                  <th className="p-3 text-right">Amount</th>
                  <th className="p-3">Received By</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#493737]">
                {filteredPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-amber-50/40 dark:hover:bg-white/5">
                    <td className="p-3 font-mono font-bold text-gray-900 dark:text-[#FFF8E7]">{p.receiptNumber}</td>
                    <td className="p-3 font-bold">{p.shopName}</td>
                    <td className="p-3">{p.paymentDate}</td>
                    <td className="p-3">
                      {p.paymentMethod} {p.referenceNumber ? `(${p.referenceNumber})` : ''}
                    </td>
                    <td className="p-3 text-gray-600 dark:text-gray-300">
                      {p.allocations.length > 0
                        ? p.allocations.map((a) => a.invoiceNumber).join(', ')
                        : p.notes || '-'}
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-green-700 dark:text-green-400">
                      {settings.currency} {p.paymentAmount.toLocaleString()}
                    </td>
                    <td className="p-3">{p.receivedBy}</td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        title="View receipt"
                        aria-label="View receipt"
                        onClick={() => setViewingReceipt(p)}
                        className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 dark:text-gray-200 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => handleEdit(p)} aria-label="Edit payment" title="Edit payment"
                        className="p-1.5 rounded-lg bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-yellow-300 cursor-pointer">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => handleDelete(p)} aria-label="Delete payment" title="Delete payment"
                        className="p-1.5 rounded-lg bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-900/40 dark:text-red-300 cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => setViewingReceipt(p)} aria-label="Open printable receipt" title="Print receipt"
                        className="p-1.5 rounded-lg bg-gray-100 text-gray-700 dark:text-gray-200 cursor-pointer">
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(activeTab === 'outstanding' || activeTab === 'overdue') && (
        <div className="bg-white dark:bg-[#261B1B] rounded-2xl border border-gray-200 dark:border-[#493737] shadow-2xs overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 dark:bg-[#302323] text-gray-600 dark:text-gray-300 font-bold uppercase text-[10px] border-b">
              <tr>
                <th className="p-3">Invoice #</th>
                <th className="p-3">Shop</th>
                <th className="p-3">Sale Date</th>
                <th className="p-3">Due Date</th>
                <th className="p-3 text-right">Total</th>
                <th className="p-3 text-right">Paid</th>
                <th className="p-3 text-right">Outstanding</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-[#493737]">
              {(activeTab === 'overdue' ? overdueInvoices : outstandingInvoices).map((inv) => {
                const isOverdue = inv.dueDate < todayStr;
                return (
                  <tr key={inv.id} className="hover:bg-amber-50/40 dark:hover:bg-white/5">
                    <td className="p-3 font-mono font-bold">{inv.invoiceNumber}</td>
                    <td className="p-3 font-bold">{inv.shopName}</td>
                    <td className="p-3">{inv.orderDate}</td>
                    <td className="p-3 font-semibold">{inv.dueDate}</td>
                    <td className="p-3 text-right font-mono">{settings.currency} {inv.grandTotal.toLocaleString()}</td>
                    <td className="p-3 text-right font-mono text-green-700 dark:text-green-400">{settings.currency} {inv.paidAmount.toLocaleString()}</td>
                    <td className="p-3 text-right font-mono font-bold text-brand-700 dark:text-red-300">
                      {settings.currency} {inv.outstandingAmount.toLocaleString()}
                    </td>
                    <td className="p-3">
                      {isOverdue ? (
                        <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold inline-flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" /> Overdue
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                          {inv.paymentStatus}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          openPayment(inv.shopId, inv.outstandingAmount);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-brand-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Collect
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Record Shop Payment Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white dark:bg-[#261B1B] w-full max-w-2xl rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto text-xs"
          >
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-base font-extrabold text-gray-900 dark:text-[#FFF8E7]">{editingPayment ? 'Edit Shop Payment' : 'Record Shop Payment'}</h3>
              <button type="button" disabled={saving} onClick={() => setIsModalOpen(false)}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-gray-700 dark:text-gray-200 block mb-1">Registered Shop *</label>
                <select
                  required
                  disabled={editingPayment !== null || saving}
                  value={shopId}
                  onChange={(e) => {
                    setShopId(e.target.value);
                    setPaymentAmount(0);
                  }}
                  className="w-full px-3 py-2 border border-gray-200 dark:border-[#493737] rounded-xl font-semibold"
                >
                  <option value="">-- Select Shop --</option>
                  {shops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.shopName} (Due: {settings.currency} {s.currentOutstandingBalance.toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-gray-700 dark:text-gray-200 block mb-1">Payment Date *</label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 dark:border-[#493737] rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 dark:text-gray-200 block mb-1">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as ShopPaymentMethod)}
                  className="w-full px-3 py-2 border border-gray-200 dark:border-[#493737] rounded-xl"
                >
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-gray-700 dark:text-gray-200 block mb-1">Reference # (Optional)</label>
                <input
                  type="text"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="Cheque / Transfer ref"
                  className="w-full px-3 py-2 border border-gray-200 dark:border-[#493737] rounded-xl"
                />
              </div>
            </div>

            {shopId && (
              <div className="space-y-3 rounded-xl border border-gray-200 dark:border-[#493737] p-4">
                <div className="flex justify-between font-bold">
                  <span>Outstanding Balance</span><span>{settings.currency} {shopBalance.toFixed(2)}</span>
                </div>
                <label className="block font-bold">Amount Received</label>
                <div className="flex gap-2">
                  <input type="number" required min="0.01" max={shopBalance} step="0.01"
                    value={paymentAmount || ''} onChange={(e) => setPaymentAmount(Number(e.target.value))}
                    className="flex-1 min-w-0 px-3 py-2 border border-gray-200 dark:border-[#493737] rounded-xl font-mono" />
                  <button type="button" onClick={() => setPaymentAmount(shopBalance)} disabled={shopBalance <= 0}
                    className="px-3 py-2 rounded-xl bg-gold-400 text-brand-900 font-bold">Full Payment</button>
                </div>
                <div className="flex justify-between"><span>Remaining Balance</span><strong>{settings.currency} {Math.max(0, shopBalance - totalAllocated).toFixed(2)}</strong></div>
                <p className="text-gray-500 dark:text-gray-400">Payments are applied to the earliest due invoices first.</p>
              </div>
            )}

            <div className="p-3 rounded-xl bg-[#FFFBEB] dark:bg-[#302323] border border-amber-200 flex justify-between font-bold">
              <span>Total Payment Amount</span>
              <span className="font-mono text-brand-700 dark:text-red-300 text-sm">
                {settings.currency} {totalAllocated.toFixed(2)}
              </span>
            </div>

            <div>
              <label className="font-bold text-gray-700 dark:text-gray-200 block mb-1">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 dark:border-[#493737] rounded-xl"
              />
            </div>

            {formError && <p className="text-red-600 font-bold">{formError}</p>}

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                disabled={saving} onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 dark:border-[#493737] font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !shopId || totalAllocated <= 0 || totalAllocated > shopBalance}
                className="px-5 py-2 rounded-xl bg-brand-700 text-white font-bold hover:bg-brand-800"
              >
                {saving ? 'Saving...' : editingPayment ? 'Save Changes' : 'Save Payment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Payment Receipt Modal */}
      {viewingReceipt && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#261B1B] w-full max-w-md rounded-2xl p-6 space-y-4 shadow-2xl text-xs">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-extrabold text-sm text-brand-700 dark:text-red-300">
                Shop Payment Receipt — {viewingReceipt.receiptNumber}
              </h3>
              <button type="button" onClick={() => setViewingReceipt(null)}>
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <div className="space-y-1.5">
              <p><strong>Business:</strong> {settings.storeName}</p>
              <p><strong>Shop:</strong> {viewingReceipt.shopName}</p>
              <p><strong>Date:</strong> {viewingReceipt.paymentDate}</p>
              <p><strong>Method:</strong> {viewingReceipt.paymentMethod}</p>
              <p><strong>Reference:</strong> {viewingReceipt.referenceNumber || '-'}</p>
              <p><strong>Received By:</strong> {viewingReceipt.receivedBy}</p>
              {viewingReceipt.allocations.map(a => <div key={a.wholesaleOrderId} className="flex justify-between"><span>{a.invoiceNumber}</span><span>{settings.currency} {a.allocatedAmount.toFixed(2)}</span></div>)}
              {viewingReceipt.notes && <p><strong>Notes:</strong> {viewingReceipt.notes}</p>}
              <p className="text-base font-extrabold text-green-700 dark:text-green-400 pt-2 border-t">
                Amount Received: {settings.currency} {viewingReceipt.paymentAmount.toFixed(2)}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-brand-700 text-white font-bold flex items-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" /> Print Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
