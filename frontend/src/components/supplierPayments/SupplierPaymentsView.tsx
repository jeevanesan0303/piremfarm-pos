import {confirmAction,alertError} from '../../lib/alerts';
import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Plus,
  Search,
  Printer,
  Pencil,
  Trash2,
  Download,
  AlertCircle,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  ShopPaymentMethod,
  SupplierPayment,
  SupplierPaymentAllocation,
} from '../../types';
import { exportReportExcel } from '../../utils/reportExport';

export const SupplierPaymentsView: React.FC = () => {
  const {
    suppliers,
    purchases,
    supplierPayments,
    recordSupplierPayment,
    editSupplierPayment,
    deleteSupplierPayment,
    settings,
    currentUser,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'history' | 'unpaid' | 'overdue'>('history');
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<SupplierPayment | null>(null);
  const [viewingVoucher, setViewingVoucher] = useState<SupplierPayment | null>(null);

  const [supplierId, setSupplierId] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<ShopPaymentMethod>('Bank Transfer');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [allocationsMap, setAllocationsMap] = useState<Record<string, number>>({});
  const [formError, setFormError] = useState('');

  const todayStr = new Date().toISOString().slice(0, 10);

  const unpaidPurchases = useMemo(
    () =>
      purchases.filter(
        (p) => (p.purchaseStatus === 'Received' || p.purchaseStatus === 'Partially Received') && p.outstandingAmount > 0,
      ),
    [purchases],
  );

  const overduePurchases = useMemo(
    () => unpaidPurchases.filter((p) => p.dueDate < todayStr),
    [unpaidPurchases, todayStr],
  );

  const supplierUnpaid = useMemo(
    () => purchases.flatMap(p => {
      if (p.supplierId !== supplierId || p.purchaseStatus === 'Cancelled') return [];
      const oldAmount = editingPayment?.allocations.filter(a => a.purchaseId === p.id)
        .reduce((sum, a) => sum + a.allocatedAmount, 0) ?? 0;
      const posted = p.purchaseStatus === 'Received' || p.purchaseStatus === 'Partially Received';
      const available = Math.round((posted ? p.outstandingAmount + oldAmount : oldAmount) * 100) / 100;
      return available > 0 ? [{ ...p, outstandingAmount: available }] : [];
    }),
    [purchases, supplierId, editingPayment],
  );

  const totalAllocated = useMemo(
    () =>
      Math.round(
        Object.values(allocationsMap).reduce((s, v) => s + (Number(v) || 0), 0) * 100,
      ) / 100,
    [allocationsMap],
  );

  const filteredPayments = useMemo(() => {
    const q = search.toLowerCase().trim();
    return supplierPayments.filter(
      (p) =>
        !q ||
        p.voucherNumber.toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q),
    );
  }, [supplierPayments, search]);

  const openNewPayment = (initialSupplier = '', initialAllocations: Record<string, number> = {}) => {
    setEditingPayment(null);
    setSupplierId(initialSupplier);
    setPaymentDate(todayStr);
    setPaymentMethod('Bank Transfer');
    setReferenceNumber('');
    setNotes('');
    setAllocationsMap(initialAllocations);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleEdit = (payment: SupplierPayment) => {
    setEditingPayment(payment);
    setSupplierId(payment.supplierId);
    setPaymentDate(payment.paymentDate);
    setPaymentMethod(payment.paymentMethod);
    setReferenceNumber(payment.referenceNumber || '');
    setNotes(payment.notes || '');
    const initial: Record<string, number> = {};
    for (const a of payment.allocations) initial[a.purchaseId] = (initial[a.purchaseId] ?? 0) + a.allocatedAmount;
    setAllocationsMap(initial);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleDelete = async (payment: SupplierPayment) => {
    if (!(await confirmAction(`Delete voucher ${payment.voucherNumber}? Allocated invoices will become unpaid or partially paid again and supplier balances will be restored.`))) return;
    try { await deleteSupplierPayment(payment.id); }
    catch (err) { void alertError(err instanceof Error ? err.message : 'Unable to delete payment.'); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const sup = suppliers.find((s) => s.id === supplierId);
    if (!sup) {
      setFormError('Select a supplier.');
      return;
    }
    if (totalAllocated <= 0) {
      setFormError('Allocate an amount greater than zero.');
      return;
    }

    const allocations: SupplierPaymentAllocation[] = [];
    for (const pur of supplierUnpaid) {
      const amt = Number(allocationsMap[pur.id] || 0);
      if (amt <= 0) continue;
      if (amt > pur.outstandingAmount) {
        setFormError(
          `Amount for ${pur.purchaseInvoiceNumber} exceeds outstanding (${settings.currency} ${pur.outstandingAmount.toFixed(2)}).`,
        );
        return;
      }
      allocations.push({
        purchaseId: pur.id,
        purchaseInvoiceNumber: pur.purchaseInvoiceNumber,
        allocatedAmount: Math.round(amt * 100) / 100,
      });
    }

    if (Object.entries(allocationsMap).some(([id, amount]) => !Number.isFinite(amount) || amount < 0 ||
      (amount > 0 && !supplierUnpaid.some(p => p.id === id)))) {
      setFormError('One or more payment allocations are invalid.');
      return;
    }
    const paymentInput: Omit<SupplierPayment, 'id' | 'voucherNumber' | 'createdAt'> = {
      supplierId: sup.id,
      supplierName: sup.companyName,
      allocations,
      paymentDate,
      paymentAmount: totalAllocated,
      paymentMethod,
      referenceNumber: referenceNumber.trim() || undefined,
      paidBy: editingPayment?.paidBy || currentUser?.name || 'Staff',
      notes: notes.trim() || undefined,
    };
    try {
      if (editingPayment) await editSupplierPayment(editingPayment.id, paymentInput);
      else await recordSupplierPayment(paymentInput);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save payment.');
      return;
    }
    setEditingPayment(null);

    setIsModalOpen(false);
    setSupplierId('');
    setAllocationsMap({});
    setReferenceNumber('');
    setNotes('');
  };

  const handleExport = () => {
    exportReportExcel({
      reportName: 'Prem_Farm_Supplier_Payments',
      storeName: settings.storeName,
      period: todayStr,
      currency: settings.currency,
      columns: [
        { key: 'voucher', label: 'Voucher #' },
        { key: 'supplier', label: 'Supplier' },
        { key: 'date', label: 'Date' },
        { key: 'method', label: 'Method' },
        { key: 'amount', label: 'Amount' },
        { key: 'paidBy', label: 'Paid By' },
      ],
      rows: filteredPayments.map((p) => ({
        voucher: p.voucherNumber,
        supplier: p.supplierName,
        date: p.paymentDate,
        method: p.paymentMethod,
        amount: p.paymentAmount,
        paidBy: p.paidBy,
      })),
    });
  };

  return (
    <div className="p-6 space-y-5 bg-[#FFFBEB] min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <Banknote className="w-6 h-6 text-brand-700" />
            Supplier Payments (Payables)
          </h1>
          <p className="text-xs text-gray-600 mt-0.5">
            Record payments made to chicken and egg suppliers against unpaid purchase invoices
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
            onClick={() => openNewPayment()}
            className="px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-bold hover:bg-brand-800 flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" /> Record Supplier Payment
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            activeTab === 'history'
              ? 'bg-brand-700 text-white'
              : 'bg-white text-gray-700 border border-gray-200'
          }`}
        >
          Payment History ({supplierPayments.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('unpaid')}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            activeTab === 'unpaid'
              ? 'bg-brand-700 text-white'
              : 'bg-white text-gray-700 border border-gray-200'
          }`}
        >
          Unpaid Purchase Invoices ({unpaidPurchases.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('overdue')}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            activeTab === 'overdue'
              ? 'bg-brand-700 text-white'
              : 'bg-white text-gray-700 border border-gray-200'
          }`}
        >
          Overdue Payables ({overduePurchases.length})
        </button>
      </div>

      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-gray-200">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search voucher # or supplier..."
                className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px] border-b">
                <tr>
                  <th className="p-3">Voucher #</th>
                  <th className="p-3">Supplier</th>
                  <th className="p-3">Date</th>
                  <th className="p-3">Method &amp; Ref</th>
                  <th className="p-3">Invoices Settled</th>
                  <th className="p-3 text-right">Amount</th>
                  <th className="p-3">Paid By</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-amber-50/40">
                    <td className="p-3 font-mono font-bold text-gray-900">{p.voucherNumber}</td>
                    <td className="p-3 font-bold">{p.supplierName}</td>
                    <td className="p-3">{p.paymentDate}</td>
                    <td className="p-3">
                      {p.paymentMethod} {p.referenceNumber ? `(${p.referenceNumber})` : ''}
                    </td>
                    <td className="p-3 text-gray-600">
                      {p.allocations.map((a) => a.purchaseInvoiceNumber).join(', ') || '-'}
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-brand-700">
                      {settings.currency} {p.paymentAmount.toLocaleString()}
                    </td>
                    <td className="p-3">{p.paidBy}</td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        title="View voucher"
                        aria-label="View voucher"
                        onClick={() => setViewingVoucher(p)}
                        className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => handleEdit(p)} title="Edit payment" aria-label="Edit payment"
                        className="p-1.5 rounded-lg bg-amber-100 text-amber-900 hover:bg-amber-200 cursor-pointer">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => handleDelete(p)} title="Delete payment" aria-label="Delete payment"
                        className="p-1.5 rounded-lg bg-red-100 text-red-700 hover:bg-red-200 cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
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

      {(activeTab === 'unpaid' || activeTab === 'overdue') && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px] border-b">
              <tr>
                <th className="p-3">Purchase #</th>
                <th className="p-3">Supplier</th>
                <th className="p-3">Purchase Date</th>
                <th className="p-3">Due Date</th>
                <th className="p-3 text-right">Total</th>
                <th className="p-3 text-right">Paid</th>
                <th className="p-3 text-right">Outstanding</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(activeTab === 'overdue' ? overduePurchases : unpaidPurchases).map((pur) => {
                const isOverdue = pur.dueDate < todayStr;
                return (
                  <tr key={pur.id} className="hover:bg-amber-50/40">
                    <td className="p-3 font-mono font-bold">{pur.purchaseInvoiceNumber}</td>
                    <td className="p-3 font-bold">{pur.supplierName}</td>
                    <td className="p-3">{pur.purchaseDate}</td>
                    <td className="p-3 font-semibold">{pur.dueDate}</td>
                    <td className="p-3 text-right font-mono">{settings.currency} {pur.grandTotal.toLocaleString()}</td>
                    <td className="p-3 text-right font-mono text-green-700">{settings.currency} {pur.paidAmount.toLocaleString()}</td>
                    <td className="p-3 text-right font-mono font-bold text-brand-700">
                      {settings.currency} {pur.outstandingAmount.toLocaleString()}
                    </td>
                    <td className="p-3">
                      {isOverdue ? (
                        <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold inline-flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" /> Overdue
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                          {pur.paymentStatus}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => openNewPayment(pur.supplierId, { [pur.id]: pur.outstandingAmount })}
                        className="px-2.5 py-1 rounded-lg bg-brand-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Pay
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Record Supplier Payment Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white w-full max-w-2xl rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto text-xs"
          >
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-base font-extrabold text-gray-900">{editingPayment ? 'Edit Supplier Payment' : 'Record Supplier Payment'}</h3>
              <button type="button" onClick={() => setIsModalOpen(false)}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Supplier *</label>
                <select
                  required
                  disabled={editingPayment !== null}
                  value={supplierId}
                  onChange={(e) => {
                    setSupplierId(e.target.value);
                    setAllocationsMap({});
                  }}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-semibold"
                >
                  <option value="">-- Select Supplier --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.companyName} (Payable: {settings.currency}{' '}
                      {(s.currentOutstandingBalance || 0).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Payment Date *</label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as ShopPaymentMethod)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Card">Card</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Reference #</label>
                <input
                  type="text"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
            </div>

            {supplierId && (
              <div className="space-y-2">
                <p className="font-bold text-gray-800">Allocate to Unpaid Purchase Invoices</p>
                {supplierUnpaid.length === 0 ? (
                  <p className="text-gray-400 p-3 bg-gray-50 rounded-xl">
                    No unpaid purchase invoices for this supplier.
                  </p>
                ) : (
                  <table className="w-full text-left border rounded-xl overflow-hidden">
                    <thead className="bg-gray-50 font-bold text-[10px] uppercase">
                      <tr>
                        <th className="p-2">Purchase #</th>
                        <th className="p-2">Due Date</th>
                        <th className="p-2 text-right">Outstanding</th>
                        <th className="p-2 text-right">Pay Amount</th>
                        <th className="p-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {supplierUnpaid.map((pur) => (
                        <tr key={pur.id}>
                          <td className="p-2 font-mono font-bold">{pur.purchaseInvoiceNumber}</td>
                          <td className="p-2">{pur.dueDate}</td>
                          <td className="p-2 text-right font-mono text-brand-700 font-bold">
                            {settings.currency} {pur.outstandingAmount.toFixed(2)}
                          </td>
                          <td className="p-2 text-right">
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              max={pur.outstandingAmount}
                              value={allocationsMap[pur.id] ?? ''}
                              onChange={(e) =>
                                setAllocationsMap((prev) => ({
                                  ...prev,
                                  [pur.id]: Number(e.target.value) || 0,
                                }))
                              }
                              className="w-28 text-right px-2 py-1 border border-gray-200 rounded-lg font-mono"
                            />
                          </td>
                          <td className="p-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setAllocationsMap((prev) => ({
                                  ...prev,
                                  [pur.id]: pur.outstandingAmount,
                                }))
                              }
                              className="px-2 py-1 rounded-lg bg-gold-400 text-brand-900 text-[10px] font-bold"
                            >
                              Full
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            <div className="p-3 rounded-xl bg-[#FFFBEB] border border-amber-200 flex justify-between font-bold">
              <span>Total Payment Amount</span>
              <span className="font-mono text-brand-700 text-sm">
                {settings.currency} {totalAllocated.toFixed(2)}
              </span>
            </div>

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
                type="submit"
                className="px-5 py-2 rounded-xl bg-brand-700 text-white font-bold hover:bg-brand-800"
              >
                {editingPayment ? 'Save Changes' : 'Save Supplier Payment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Payment Voucher Modal */}
      {viewingVoucher && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl p-6 space-y-4 shadow-2xl text-xs">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-extrabold text-sm text-brand-700">
                Supplier Payment Voucher — {viewingVoucher.voucherNumber}
              </h3>
              <button type="button" onClick={() => setViewingVoucher(null)}>
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <div className="space-y-1.5">
              <p><strong>Business:</strong> {settings.storeName}</p>
              <p><strong>Supplier:</strong> {viewingVoucher.supplierName}</p>
              <p><strong>Date:</strong> {viewingVoucher.paymentDate}</p>
              <p><strong>Method:</strong> {viewingVoucher.paymentMethod}</p>
              <p><strong>Reference:</strong> {viewingVoucher.referenceNumber || '-'}</p>
              <p><strong>Paid By:</strong> {viewingVoucher.paidBy}</p>
              <p className="text-base font-extrabold text-brand-700 pt-2 border-t">
                Amount Paid: {settings.currency} {viewingVoucher.paymentAmount.toFixed(2)}
              </p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-brand-700 text-white font-bold flex items-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" /> Print Voucher
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
