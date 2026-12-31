import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Store,
  Phone,
  MapPin,
  Printer,
  Download,
  AlertCircle,
  Truck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Shop } from '../../types';
import { exportReportExcel } from '../../utils/reportExport';

interface ShopDetailsViewProps {
  shop: Shop;
  onBack: () => void;
}

export const ShopDetailsView: React.FC<ShopDetailsViewProps> = ({ shop, onBack }) => {
  const { wholesaleOrders, shopPayments, settings } = useApp();
  const [activeTab, setActiveTab] = useState<
    'overview' | 'orders' | 'payments' | 'outstanding' | 'deliveries' | 'statement'
  >('overview');

  const shopOrders = useMemo(
    () => wholesaleOrders.filter((o) => o.shopId === shop.id),
    [wholesaleOrders, shop.id],
  );

  const payments = useMemo(
    () => shopPayments.filter((p) => p.shopId === shop.id),
    [shopPayments, shop.id],
  );

  const outstandingInvoices = useMemo(
    () =>
      shopOrders.filter(
        (o) => o.orderStatus !== 'Cancelled' && o.outstandingAmount > 0,
      ),
    [shopOrders],
  );

  const todayStr = new Date().toISOString().slice(0, 10);

  const statementEntries = useMemo(() => {
    const entries: {
      date: string;
      ref: string;
      description: string;
      debit: number;
      credit: number;
    }[] = [];

    if (shop.openingOutstandingBalance > 0) {
      entries.push({
        date: shop.registrationDate,
        ref: 'OPENING',
        description: 'Opening Balance',
        debit: shop.openingOutstandingBalance,
        credit: 0,
      });
    }

    shopOrders
      .filter((o) => o.orderStatus !== 'Cancelled')
      .forEach((o) => {
        entries.push({
          date: o.orderDate,
          ref: o.invoiceNumber,
          description: `Wholesale Order (${o.items.length} items)`,
          debit: o.grandTotal,
          credit: 0,
        });
      });

    payments.forEach((p) => {
      entries.push({
        date: p.paymentDate,
        ref: p.receiptNumber,
        description: `Payment (${p.paymentMethod})`,
        debit: 0,
        credit: p.paymentAmount,
      });
    });

    return entries.sort((a, b) => a.date.localeCompare(b.date));
  }, [shop, shopOrders, payments]);

  const handleExportStatement = () => {
    let running = 0;
    exportReportExcel({
      reportName: `Shop_Statement_${shop.shopName}`,
      storeName: settings.storeName,
      period: `As of ${todayStr}`,
      currency: settings.currency,
      columns: [
        { key: 'date', label: 'Date' },
        { key: 'ref', label: 'Reference' },
        { key: 'desc', label: 'Description' },
        { key: 'debit', label: 'Debit (Invoice)' },
        { key: 'credit', label: 'Credit (Payment)' },
        { key: 'balance', label: 'Running Balance' },
      ],
      rows: statementEntries.map((e) => {
        running = Math.round((running + e.debit - e.credit) * 100) / 100;
        return {
          date: e.date,
          ref: e.ref,
          desc: e.description,
          debit: e.debit,
          credit: e.credit,
          balance: running,
        };
      }),
    });
  };

  return (
    <div className="p-6 space-y-5 bg-[#FFFBEB] min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-gray-700" />
          </button>
          <div>
            <h1 className="text-xl font-extrabold text-gray-900 flex items-center gap-2">
              <Store className="w-5 h-5 text-brand-700" />
              {shop.shopName}
            </h1>
            <p className="text-xs text-gray-600">
              {shop.shopType} • {shop.city} • Owner: {shop.ownerName}
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExportStatement}
            className="px-3.5 py-2 rounded-xl bg-gold-400 text-brand-900 text-xs font-bold hover:bg-gold-500 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export Statement
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl bg-brand-700 text-white text-xs font-bold hover:bg-brand-800 flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-200">
          <p className="text-xs text-gray-500 font-semibold">Total Purchases</p>
          <p className="text-lg font-extrabold font-mono mt-1">
            {settings.currency} {shop.totalPurchases.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200">
          <p className="text-xs text-gray-500 font-semibold">Total Payments</p>
          <p className="text-lg font-extrabold font-mono text-green-700 mt-1">
            {settings.currency} {shop.totalPayments.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200">
          <p className="text-xs text-gray-500 font-semibold">Outstanding Balance</p>
          <p className="text-lg font-extrabold font-mono text-brand-700 mt-1">
            {settings.currency}{' '}
            {shop.currentOutstandingBalance.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200">
          <p className="text-xs text-gray-500 font-semibold">Available Credit ({shop.paymentTerms})</p>
          <p className="text-lg font-extrabold font-mono text-amber-700 mt-1">
            {settings.currency}{' '}
            {Math.max(0, shop.creditLimit - shop.currentOutstandingBalance).toLocaleString('en-LK', {
              minimumFractionDigits: 2,
            })}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'orders', label: `Wholesale Orders (${shopOrders.length})` },
            { id: 'payments', label: `Payment History (${payments.length})` },
            { id: 'outstanding', label: `Outstanding Invoices (${outstandingInvoices.length})` },
            { id: 'deliveries', label: 'Delivery History' },
            { id: 'statement', label: 'Account Statement' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === tab.id
                ? 'bg-brand-700 text-white'
                : 'bg-white text-gray-700 border border-gray-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 p-5 text-xs">
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h3 className="font-extrabold text-sm text-gray-900 border-b pb-1.5">
                Contact &amp; Location
              </h3>
              <p className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-brand-700" />
                <span>
                  {shop.primaryPhone}
                  {shop.secondaryPhone ? ` / ${shop.secondaryPhone}` : ''}
                </span>
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-brand-700" />
                <span>
                  {shop.address}, {shop.city}
                </span>
              </p>
              <p><strong>Contact Person:</strong> {shop.contactPerson}</p>
              <p><strong>Email:</strong> {shop.email || '-'}</p>
            </div>
            <div className="space-y-2">
              <h3 className="font-extrabold text-sm text-gray-900 border-b pb-1.5">
                Credit &amp; Delivery Terms
              </h3>
              <p><strong>Registration Date:</strong> {shop.registrationDate}</p>
              <p><strong>Credit Limit:</strong> {settings.currency} {shop.creditLimit.toLocaleString()}</p>
              <p><strong>Payment Terms:</strong> {shop.paymentTerms}</p>
              <p><strong>Delivery Info:</strong> {shop.deliveryInfo || '-'}</p>
              <p><strong>Notes:</strong> {shop.notes || '-'}</p>
            </div>
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 font-bold text-[10px] uppercase border-b">
                <tr>
                  <th className="p-2.5">Invoice #</th>
                  <th className="p-2.5">Date</th>
                  <th className="p-2.5 text-right">Grand Total</th>
                  <th className="p-2.5 text-right">Paid</th>
                  <th className="p-2.5 text-right">Outstanding</th>
                  <th className="p-2.5">Payment</th>
                  <th className="p-2.5">Order Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {shopOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="p-2.5 font-mono font-bold">{o.invoiceNumber}</td>
                    <td className="p-2.5">{o.orderDate}</td>
                    <td className="p-2.5 text-right font-mono">{settings.currency} {o.grandTotal.toLocaleString()}</td>
                    <td className="p-2.5 text-right font-mono text-green-700">{settings.currency} {o.paidAmount.toLocaleString()}</td>
                    <td className="p-2.5 text-right font-mono text-brand-700 font-bold">{settings.currency} {o.outstandingAmount.toLocaleString()}</td>
                    <td className="p-2.5">{o.paymentStatus}</td>
                    <td className="p-2.5">{o.orderStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'payments' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 font-bold text-[10px] uppercase border-b">
                <tr>
                  <th className="p-2.5">Receipt #</th>
                  <th className="p-2.5">Date</th>
                  <th className="p-2.5">Method</th>
                  <th className="p-2.5">Reference</th>
                  <th className="p-2.5 text-right">Amount</th>
                  <th className="p-2.5">Received By</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="p-2.5 font-mono font-bold">{p.receiptNumber}</td>
                    <td className="p-2.5">{p.paymentDate}</td>
                    <td className="p-2.5">{p.paymentMethod}</td>
                    <td className="p-2.5 font-mono">{p.referenceNumber || '-'}</td>
                    <td className="p-2.5 text-right font-mono font-bold text-green-700">
                      {settings.currency} {p.paymentAmount.toLocaleString()}
                    </td>
                    <td className="p-2.5">{p.receivedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'outstanding' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 font-bold text-[10px] uppercase border-b">
                <tr>
                  <th className="p-2.5">Invoice #</th>
                  <th className="p-2.5">Order Date</th>
                  <th className="p-2.5">Due Date</th>
                  <th className="p-2.5 text-right">Invoice Total</th>
                  <th className="p-2.5 text-right">Outstanding</th>
                  <th className="p-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {outstandingInvoices.map((o) => {
                  const isOverdue = o.dueDate < todayStr;
                  return (
                    <tr key={o.id}>
                      <td className="p-2.5 font-mono font-bold">{o.invoiceNumber}</td>
                      <td className="p-2.5">{o.orderDate}</td>
                      <td className="p-2.5 font-semibold">{o.dueDate}</td>
                      <td className="p-2.5 text-right font-mono">{settings.currency} {o.grandTotal.toLocaleString()}</td>
                      <td className="p-2.5 text-right font-mono font-bold text-brand-700">
                        {settings.currency} {o.outstandingAmount.toLocaleString()}
                      </td>
                      <td className="p-2.5">
                        {isOverdue ? (
                          <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-bold inline-flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" /> Overdue
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                            {o.paymentStatus}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'deliveries' && (
          <div className="space-y-2">
            {shopOrders.map((o) => (
              <div
                key={o.id}
                className="p-3 rounded-xl border border-gray-200 flex items-center justify-between"
              >
                <div className="flex items-center gap-2.5">
                  <Truck className="w-4 h-4 text-brand-700" />
                  <div>
                    <p className="font-bold">{o.invoiceNumber}</p>
                    <p className="text-[11px] text-gray-500">
                      Expected: {o.expectedDeliveryDate} • {o.items.length} items
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 font-bold text-[11px]">
                  {o.deliveryStatus}
                </span>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'statement' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 font-bold text-[10px] uppercase border-b">
                <tr>
                  <th className="p-2.5">Date</th>
                  <th className="p-2.5">Ref</th>
                  <th className="p-2.5">Description</th>
                  <th className="p-2.5 text-right">Debit</th>
                  <th className="p-2.5 text-right">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {statementEntries.map((e, idx) => (
                  <tr key={idx}>
                    <td className="p-2.5">{e.date}</td>
                    <td className="p-2.5 font-mono font-bold">{e.ref}</td>
                    <td className="p-2.5">{e.description}</td>
                    <td className="p-2.5 text-right font-mono">
                      {e.debit > 0 ? `${settings.currency} ${e.debit.toLocaleString()}` : '-'}
                    </td>
                    <td className="p-2.5 text-right font-mono text-green-700">
                      {e.credit > 0 ? `${settings.currency} ${e.credit.toLocaleString()}` : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
