import {saleLineAmount} from '../../utils/salePricing';
import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  FileText,
  Printer,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getStockStatusLabel } from '../../services/inventoryService';
import {
  ReportColumn,
  exportReportExcel,
  exportReportPDF,
} from '../../utils/reportExport';

type ReportGroup = 'sales' | 'shops' | 'purchases' | 'inventory' | 'financial';

export const ReportsView: React.FC = () => {
  const {
    orders,
    wholesaleOrders,
    shopPayments,
    purchases,
    supplierPayments,
    shops,
    suppliers,
    products,
    stockMovements,
    wastageRecords,
    expenses,
    settings,
  } = useApp();

  const [group, setGroup] = useState<ReportGroup>('sales');
  const [subReport, setSubReport] = useState<string>('Daily Sales');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shopFilter, setShopFilter] = useState('All');
  const [supplierFilter, setSupplierFilter] = useState('All');
  const [productFilter, setProductFilter] = useState('All');

  const subReportsMap: Record<ReportGroup, string[]> = {
    sales: [
      'Daily Sales',
      'Monthly Sales',
      'Retail Sales',
      'Wholesale Sales',
      'Product-wise Sales',
      'Category-wise Sales',
      'Cashier-wise Sales',
      'Payment Method Breakdown',
    ],
    shops: [
      'Shop-wise Sales',
      'Outstanding Shop Balances',
      'Overdue Invoices',
      'Shop Payment History',
      'Shop Account Statement',
    ],
    purchases: [
      'Daily Purchases',
      'Monthly Purchases',
      'Supplier-wise Purchases',
      'Product-wise Purchases',
      'Outstanding Supplier Balances',
      'Supplier Payment History',
    ],
    inventory: [
      'Current Stock',
      'Stock Movement',
      'Low Stock',
      'Expiring Stock',
      'Expired Stock',
      'Stock Valuation',
      'Stock Wastage',
    ],
    financial: ['Financial Summary (P&L & Balances)'],
  };

  const handleGroupChange = (g: ReportGroup) => {
    setGroup(g);
    setSubReport(subReportsMap[g][0]);
  };

  const inRange = (ymd: string) => ymd >= startDate && ymd <= endDate;

  const { columns, rows } = useMemo((): {
    columns: ReportColumn[];
    rows: Record<string, string | number>[];
  } => {
    const validRetail = orders.filter(
      (o) => o.status !== 'Cancelled' && inRange(o.createdAt.slice(0, 10)),
    );
    const validWholesale = wholesaleOrders.filter(
      (w) =>
        w.orderStatus !== 'Cancelled' &&
        inRange(w.orderDate) &&
        (shopFilter === 'All' || w.shopId === shopFilter),
    );
    const validPurchases = purchases.filter(
      (p) =>
        p.purchaseStatus !== 'Cancelled' &&
        inRange(p.purchaseDate) &&
        (supplierFilter === 'All' || p.supplierId === supplierFilter),
    );
    const canonical = products.filter((p) => !p.linkedStockProductId);
    const todayStr = new Date().toISOString().slice(0, 10);

    // SALES REPORTS
    if (group === 'sales') {
      if (subReport === 'Retail Sales') {
        return {
          columns: [
            { key: 'id', label: 'Order #' },
            { key: 'date', label: 'Date' },
            { key: 'customer', label: 'Customer' },
            { key: 'method', label: 'Payment' },
            { key: 'cashier', label: 'Cashier' },
            { key: 'total', label: 'Total' },
          ],
          rows: validRetail.map((o) => ({
            id: o.id,
            date: o.createdAt.slice(0, 10),
            customer: o.customerName,
            method: o.paymentMethod,
            cashier: o.cashierName,
            total: o.total.toFixed(2),
          })),
        };
      }
      if (subReport === 'Wholesale Sales') {
        return {
          columns: [
            { key: 'invoice', label: 'Invoice #' },
            { key: 'date', label: 'Date' },
            { key: 'shop', label: 'Shop' },
            { key: 'total', label: 'Grand Total' },
            { key: 'paid', label: 'Paid' },
            { key: 'outstanding', label: 'Outstanding' },
          ],
          rows: validWholesale.map((w) => ({
            invoice: w.invoiceNumber,
            date: w.orderDate,
            shop: w.shopName,
            total: w.grandTotal.toFixed(2),
            paid: w.paidAmount.toFixed(2),
            outstanding: w.outstandingAmount.toFixed(2),
          })),
        };
      }
      if (subReport === 'Product-wise Sales') {
        const map = new Map<string, { name: string; qty: number; unit: string; rev: number }>();
        validRetail.forEach((o) =>
          o.items.forEach((i) => {
            if (productFilter !== 'All' && i.product.id !== productFilter) return;
            const cur = map.get(i.product.id) || { name: i.product.name, qty: 0, unit: i.product.unit, rev: 0 };
            cur.qty += Number(i.baseQuantity ?? i.quantity);
            cur.rev += saleLineAmount(i);
            map.set(i.product.id, cur);
          }),
        );
        validWholesale.forEach((w) =>
          w.items.forEach((i) => {
            if (productFilter !== 'All' && i.productId !== productFilter) return;
            const cur = map.get(i.productId) || { name: i.productName, qty: 0, unit: i.baseUnit, rev: 0 };
            cur.qty += i.baseQuantity;
            cur.rev += i.lineTotal;
            map.set(i.productId, cur);
          }),
        );
        return {
          columns: [
            { key: 'name', label: 'Product' },
            { key: 'qty', label: 'Total Base Qty' },
            { key: 'rev', label: 'Revenue' },
          ],
          rows: Array.from(map.values()).map((v) => ({
            name: v.name,
            qty: `${v.qty.toFixed(2)} ${v.unit}`,
            rev: v.rev.toFixed(2),
          })),
        };
      }
      if (subReport === 'Category-wise Sales') {
        const map = new Map<string, number>();
        validRetail.forEach((o) =>
          o.items.forEach((i) => {
            map.set(i.product.category, (map.get(i.product.category) || 0) + saleLineAmount(i));
          }),
        );
        return {
          columns: [
            { key: 'cat', label: 'Category' },
            { key: 'rev', label: 'Retail Revenue' },
          ],
          rows: Array.from(map.entries()).map(([cat, rev]) => ({ cat, rev: rev.toFixed(2) })),
        };
      }
      if (subReport === 'Cashier-wise Sales') {
        const map = new Map<string, { count: number; total: number }>();
        validRetail.forEach((o) => {
          const cur = map.get(o.cashierName) || { count: 0, total: 0 };
          cur.count += 1;
          cur.total += o.total;
          map.set(o.cashierName, cur);
        });
        return {
          columns: [
            { key: 'cashier', label: 'Cashier' },
            { key: 'orders', label: 'Orders' },
            { key: 'total', label: 'Total Sales' },
          ],
          rows: Array.from(map.entries()).map(([cashier, v]) => ({
            cashier,
            orders: v.count,
            total: v.total.toFixed(2),
          })),
        };
      }
      if (subReport === 'Payment Method Breakdown') {
        const map = new Map<string, number>();
        validRetail.forEach((o) => map.set(o.paymentMethod, (map.get(o.paymentMethod) || 0) + o.total));
        return {
          columns: [
            { key: 'method', label: 'Payment Method' },
            { key: 'total', label: 'Total Amount' },
          ],
          rows: Array.from(map.entries()).map(([method, total]) => ({
            method,
            total: total.toFixed(2),
          })),
        };
      }
      // Daily / Monthly Sales
      const map = new Map<string, { retail: number; wholesale: number }>();
      validRetail.forEach((o) => {
        const key = subReport === 'Monthly Sales' ? o.createdAt.slice(0, 7) : o.createdAt.slice(0, 10);
        const cur = map.get(key) || { retail: 0, wholesale: 0 };
        cur.retail += o.total;
        map.set(key, cur);
      });
      validWholesale.forEach((w) => {
        const key = subReport === 'Monthly Sales' ? w.orderDate.slice(0, 7) : w.orderDate;
        const cur = map.get(key) || { retail: 0, wholesale: 0 };
        cur.wholesale += w.grandTotal;
        map.set(key, cur);
      });
      return {
        columns: [
          { key: 'period', label: subReport === 'Monthly Sales' ? 'Month' : 'Date' },
          { key: 'retail', label: 'Retail Sales' },
          { key: 'wholesale', label: 'Wholesale Sales' },
          { key: 'total', label: 'Total Sales' },
        ],
        rows: Array.from(map.entries())
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([period, v]) => ({
            period,
            retail: v.retail.toFixed(2),
            wholesale: v.wholesale.toFixed(2),
            total: (v.retail + v.wholesale).toFixed(2),
          })),
      };
    }

    // SHOP REPORTS
    if (group === 'shops') {
      if (subReport === 'Overdue Invoices') {
        return {
          columns: [
            { key: 'invoice', label: 'Invoice #' },
            { key: 'shop', label: 'Shop' },
            { key: 'due', label: 'Due Date' },
            { key: 'outstanding', label: 'Overdue Amount' },
          ],
          rows: wholesaleOrders
            .filter((w) => w.orderStatus !== 'Cancelled' && w.outstandingAmount > 0 && w.dueDate < todayStr)
            .map((w) => ({
              invoice: w.invoiceNumber,
              shop: w.shopName,
              due: w.dueDate,
              outstanding: w.outstandingAmount.toFixed(2),
            })),
        };
      }
      if (subReport === 'Shop Payment History') {
        return {
          columns: [
            { key: 'receipt', label: 'Receipt #' },
            { key: 'date', label: 'Date' },
            { key: 'shop', label: 'Shop' },
            { key: 'method', label: 'Method' },
            { key: 'amount', label: 'Amount' },
          ],
          rows: shopPayments
            .filter((p) => inRange(p.paymentDate) && (shopFilter === 'All' || p.shopId === shopFilter))
            .map((p) => ({
              receipt: p.receiptNumber,
              date: p.paymentDate,
              shop: p.shopName,
              method: p.paymentMethod,
              amount: p.paymentAmount.toFixed(2),
            })),
        };
      }
      return {
        columns: [
          { key: 'shop', label: 'Shop Name' },
          { key: 'city', label: 'City' },
          { key: 'purchases', label: 'Total Purchases' },
          { key: 'payments', label: 'Total Payments' },
          { key: 'outstanding', label: 'Outstanding Balance' },
        ],
        rows: shops
          .filter((s) => shopFilter === 'All' || s.id === shopFilter)
          .map((s) => ({
            shop: s.shopName,
            city: s.city,
            purchases: s.totalPurchases.toFixed(2),
            payments: s.totalPayments.toFixed(2),
            outstanding: s.currentOutstandingBalance.toFixed(2),
          })),
      };
    }

    // PURCHASE REPORTS
    if (group === 'purchases') {
      if (subReport === 'Outstanding Supplier Balances') {
        return {
          columns: [
            { key: 'supplier', label: 'Supplier' },
            { key: 'type', label: 'Type' },
            { key: 'purchases', label: 'Total Purchases' },
            { key: 'paid', label: 'Total Paid' },
            { key: 'payable', label: 'Outstanding Payable' },
          ],
          rows: suppliers.map((s) => ({
            supplier: s.companyName,
            type: s.supplierType,
            purchases: s.totalPurchases.toFixed(2),
            paid: s.totalPayments.toFixed(2),
            payable: s.currentOutstandingBalance.toFixed(2),
          })),
        };
      }
      if (subReport === 'Supplier Payment History') {
        return {
          columns: [
            { key: 'voucher', label: 'Voucher #' },
            { key: 'date', label: 'Date' },
            { key: 'supplier', label: 'Supplier' },
            { key: 'method', label: 'Method' },
            { key: 'amount', label: 'Amount' },
          ],
          rows: supplierPayments
            .filter((p) => inRange(p.paymentDate) && (supplierFilter === 'All' || p.supplierId === supplierFilter))
            .map((p) => ({
              voucher: p.voucherNumber,
              date: p.paymentDate,
              supplier: p.supplierName,
              method: p.paymentMethod,
              amount: p.paymentAmount.toFixed(2),
            })),
        };
      }
      return {
        columns: [
          { key: 'invoice', label: 'Purchase #' },
          { key: 'date', label: 'Date' },
          { key: 'supplier', label: 'Supplier' },
          { key: 'total', label: 'Grand Total' },
          { key: 'outstanding', label: 'Payable' },
          { key: 'status', label: 'Status' },
        ],
        rows: validPurchases.map((p) => ({
          invoice: p.purchaseInvoiceNumber,
          date: p.purchaseDate,
          supplier: p.supplierName,
          total: p.grandTotal.toFixed(2),
          outstanding: p.outstandingAmount.toFixed(2),
          status: p.purchaseStatus,
        })),
      };
    }

    // INVENTORY REPORTS
    if (group === 'inventory') {
      if (subReport === 'Stock Movement') {
        return {
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'product', label: 'Product' },
            { key: 'type', label: 'Movement' },
            { key: 'qty', label: 'Delta' },
            { key: 'ref', label: 'Reference' },
          ],
          rows: stockMovements
            .filter((m) => inRange(m.createdAt.slice(0, 10)))
            .map((m) => ({
              date: m.createdAt.slice(0, 10),
              product: m.productName,
              type: m.movementType,
              qty: `${m.quantity} ${m.unit}`,
              ref: m.referenceId || '-',
            })),
        };
      }
      if (subReport === 'Stock Wastage') {
        return {
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'product', label: 'Product' },
            { key: 'qty', label: 'Quantity' },
            { key: 'reason', label: 'Reason' },
            { key: 'loss', label: 'Loss Value' },
          ],
          rows: wastageRecords
            .filter((w) => inRange(w.recordedDate))
            .map((w) => ({
              date: w.recordedDate,
              product: w.productName,
              qty: `${w.quantity} ${w.unit}`,
              reason: w.reason,
              loss: w.totalLossValue.toFixed(2),
            })),
        };
      }
      const filteredInv = canonical.filter((p) => {
        const st = getStockStatusLabel(p, products);
        if (subReport === 'Low Stock') return st === 'Low Stock' || st === 'Out of Stock';
        if (subReport === 'Expiring Stock') return st === 'Expiring Soon';
        if (subReport === 'Expired Stock') return st === 'Expired';
        return true;
      });
      return {
        columns: [
          { key: 'name', label: 'Product' },
          { key: 'category', label: 'Category' },
          { key: 'stock', label: 'Physical Stock' },
          { key: 'cost', label: 'Unit Cost' },
          { key: 'value', label: 'Stock Value' },
          { key: 'status', label: 'Status' },
        ],
        rows: filteredInv.map((p) => ({
          name: p.name,
          category: p.category,
          stock: `${p.stock} ${p.unit}`,
          cost: p.purchasePrice.toFixed(2),
          value: (p.stock * p.purchasePrice).toFixed(2),
          status: getStockStatusLabel(p, products),
        })),
      };
    }

    // FINANCIAL SUMMARY (Consistent Weighted Average COGS & P&L)
    const retailRev = validRetail.reduce((s, o) => s + o.total, 0);
    const wholesaleRev = validWholesale.reduce((s, w) => s + w.grandTotal, 0);
    const totalRevenue = retailRev + wholesaleRev;

    const cogs =
      validRetail.reduce(
        (s, o) =>
          s +
          o.items.reduce(
            (a, i) => a + Number(i.baseQuantity ?? i.quantity) * i.product.purchasePrice,
            0,
          ),
        0,
      ) +
      validWholesale.reduce(
        (s, w) =>
          s + w.items.reduce((a, i) => a + i.baseQuantity * i.costPricePerBase, 0),
        0,
      );

    const grossProfit = totalRevenue - cogs;
    const operatingExpenses = expenses
      .filter((e) => inRange(e.date))
      .reduce((s, e) => s + e.amount, 0);
    const wastageLoss = wastageRecords
      .filter((w) => inRange(w.recordedDate))
      .reduce((s, w) => s + w.totalLossValue, 0);
    const estimatedNetProfit = grossProfit - operatingExpenses - wastageLoss;
    const accountsReceivable = shops.reduce((s, sh) => s + sh.currentOutstandingBalance, 0);
    const accountsPayable = suppliers.reduce((s, sup) => s + sup.currentOutstandingBalance, 0);

    return {
      columns: [
        { key: 'metric', label: 'Financial Metric' },
        { key: 'amount', label: `Amount (${settings.currency})` },
      ],
      rows: [
        { metric: 'Retail Sales Revenue', amount: retailRev.toFixed(2) },
        { metric: 'Wholesale Sales Revenue', amount: wholesaleRev.toFixed(2) },
        { metric: 'Total Sales Revenue', amount: totalRevenue.toFixed(2) },
        { metric: 'Cost of Goods Sold (Weighted Avg Cost)', amount: cogs.toFixed(2) },
        { metric: 'Gross Profit (Revenue - COGS)', amount: grossProfit.toFixed(2) },
        { metric: 'Operating Expenses', amount: operatingExpenses.toFixed(2) },
        { metric: 'Wastage Loss', amount: wastageLoss.toFixed(2) },
        { metric: 'Estimated Net Profit', amount: estimatedNetProfit.toFixed(2) },
        { metric: 'Accounts Receivable (Shop Balances)', amount: accountsReceivable.toFixed(2) },
        { metric: 'Accounts Payable (Supplier Balances)', amount: accountsPayable.toFixed(2) },
      ],
    };
  }, [
    group,
    subReport,
    startDate,
    endDate,
    shopFilter,
    supplierFilter,
    productFilter,
    orders,
    wholesaleOrders,
    purchases,
    shopPayments,
    supplierPayments,
    shops,
    suppliers,
    products,
    stockMovements,
    wastageRecords,
    expenses,
    settings.currency,
  ]);

  const exportOpts = {
    reportName: subReport,
    storeName: settings.storeName,
    period: `${startDate} to ${endDate}`,
    columns,
    rows,
    currency: settings.currency,
  };

  return (
    <div className="p-6 space-y-5 bg-[#FFFBEB] min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-brand-700" />
            Business &amp; Financial Reports
          </h1>
          <p className="text-xs text-gray-600 mt-0.5">
            Sales, wholesale shops, supplier purchases, inventory valuation and P&amp;L reports
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => exportReportExcel(exportOpts)}
            className="px-3.5 py-2 rounded-xl bg-gold-400 text-brand-900 text-xs font-bold hover:bg-gold-500 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Excel
          </button>
          <button
            type="button"
            onClick={() => exportReportPDF(exportOpts)}
            className="px-3.5 py-2 rounded-xl bg-brand-700 text-white text-xs font-bold hover:bg-brand-800 flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-4 h-4" /> PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl bg-white border border-gray-300 text-gray-700 text-xs font-bold hover:bg-gray-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print
          </button>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'sales', label: 'Sales Reports' },
            { id: 'shops', label: 'Shop Reports' },
            { id: 'purchases', label: 'Purchase Reports' },
            { id: 'inventory', label: 'Inventory Reports' },
            { id: 'financial', label: 'Financial Reports' },
          ] as const
        ).map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => handleGroupChange(g.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              group === g.id
                ? 'bg-brand-700 text-white'
                : 'bg-white text-gray-700 border border-gray-200'
            }`}
          >
            {g.label}
          </button>
        ))}
      </div>

      {/* Sub-Report Pills + Filters */}
      <div className="bg-white p-4 rounded-2xl border border-gray-200 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {subReportsMap[group].map((sr) => (
            <button
              key={sr}
              type="button"
              onClick={() => setSubReport(sr)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                subReport === sr
                  ? 'bg-gold-400 text-brand-900'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {sr}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-3 pt-2 border-t border-gray-100 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-gray-600">From:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-2.5 py-1.5 border border-gray-200 rounded-lg"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-gray-600">To:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-2.5 py-1.5 border border-gray-200 rounded-lg"
            />
          </div>
          {group === 'shops' && (
            <select
              value={shopFilter}
              onChange={(e) => setShopFilter(e.target.value)}
              className="px-2.5 py-1.5 border border-gray-200 rounded-lg font-semibold"
            >
              <option value="All">All Shops</option>
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shopName}
                </option>
              ))}
            </select>
          )}
          {group === 'purchases' && (
            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="px-2.5 py-1.5 border border-gray-200 rounded-lg font-semibold"
            >
              <option value="All">All Suppliers</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.companyName}
                </option>
              ))}
            </select>
          )}
          {subReport === 'Product-wise Sales' && (
            <select
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              className="px-2.5 py-1.5 border border-gray-200 rounded-lg font-semibold"
            >
              <option value="All">All Products</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Report Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px] border-b">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className="p-3">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="p-8 text-center text-gray-400">
                  No records found for this report and date range.
                </td>
              </tr>
            ) : (
              rows.map((r, idx) => (
                <tr key={idx} className="hover:bg-amber-50/40">
                  {columns.map((c) => (
                    <td key={c.key} className="p-3 font-medium text-gray-800">
                      {String(r[c.key] ?? '-')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
