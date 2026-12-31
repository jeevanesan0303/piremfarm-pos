import React, { useEffect, useRef } from 'react';
import {
  Search,
  X,
  Package,
  ShoppingBag,
  Users,
  Truck,
  Store,
  FileSpreadsheet,
  ShoppingCart,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const GlobalSearchModal: React.FC = () => {
  const {
    isSearchOpen,
    setIsSearchOpen,
    searchQuery,
    setSearchQuery,
    products,
    orders,
    customers,
    shops,
    suppliers,
    wholesaleOrders,
    purchases,
    setActiveView,
    setSelectedShopForDetails,
    addToCart,
    settings,
  } = useApp();

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isSearchOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isSearchOpen]);

  if (!isSearchOpen) return null;

  const query = searchQuery.toLowerCase().trim();

  const matchedProducts = query
    ? products.filter(
        (p) =>
          p.name.toLowerCase().includes(query) ||
          p.barcode.includes(query) ||
          p.sku.toLowerCase().includes(query),
      )
    : [];
  const matchedOrders = query
    ? orders.filter(
        (o) =>
          o.id.toLowerCase().includes(query) ||
          o.customerName.toLowerCase().includes(query),
      )
    : [];
  const matchedShops = query
    ? shops.filter(
        (s) =>
          s.shopName.toLowerCase().includes(query) ||
          s.ownerName.toLowerCase().includes(query) ||
          s.city.toLowerCase().includes(query) ||
          s.primaryPhone.includes(query),
      )
    : [];
  const matchedWholesale = query
    ? wholesaleOrders.filter(
        (w) =>
          w.invoiceNumber.toLowerCase().includes(query) ||
          w.shopName.toLowerCase().includes(query),
      )
    : [];
  const matchedSuppliers = query
    ? suppliers.filter(
        (s) =>
          s.companyName.toLowerCase().includes(query) ||
          s.supplierName.toLowerCase().includes(query) ||
          s.owner.toLowerCase().includes(query),
      )
    : [];
  const matchedPurchases = query
    ? purchases.filter(
        (p) =>
          p.purchaseInvoiceNumber.toLowerCase().includes(query) ||
          p.supplierName.toLowerCase().includes(query),
      )
    : [];
  const matchedCustomers = query
    ? customers.filter(
        (c) =>
          c.name.toLowerCase().includes(query) || c.mobile.includes(query),
      )
    : [];

  const noResults =
    query &&
    matchedProducts.length === 0 &&
    matchedOrders.length === 0 &&
    matchedShops.length === 0 &&
    matchedWholesale.length === 0 &&
    matchedSuppliers.length === 0 &&
    matchedPurchases.length === 0 &&
    matchedCustomers.length === 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start justify-center pt-16 p-4">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-gray-200 overflow-hidden flex flex-col max-h-[82vh]">
        <div className="p-4 border-b border-gray-200 flex items-center gap-3 bg-[#FFFBEB]">
          <Search className="w-5 h-5 text-brand-700" />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search products, shops, suppliers, wholesale invoices, purchases, customers..."
            className="flex-1 bg-transparent text-sm focus:outline-none text-gray-800 placeholder-gray-400 font-medium"
          />
          <button
            onClick={() => {
              setIsSearchOpen(false);
              setSearchQuery('');
            }}
            className="p-1 rounded-lg hover:bg-gray-200 text-gray-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {!query && (
            <div className="text-center py-8 text-gray-400 text-xs">
              Type to search across Products, Registered Shops, Wholesale Orders, Suppliers, Purchases, Orders, and Customers...
            </div>
          )}

          {matchedProducts.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">
                <Package className="w-3.5 h-3.5 text-brand-700" /> Products ({matchedProducts.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchedProducts.slice(0, 6).map((p) => (
                  <div
                    key={p.id}
                    onClick={() => {
                      addToCart(p);
                      setActiveView('pos');
                      setIsSearchOpen(false);
                    }}
                    className="flex items-center gap-3 p-2 rounded-xl hover:bg-red-50/60 border border-gray-100 cursor-pointer transition-colors"
                  >
                    <img src={p.image} alt={p.name} className="w-10 h-10 rounded-lg object-cover" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-gray-800 truncate">{p.name}</p>
                      <p className="text-[10px] text-gray-500">
                        {p.category} • Stock: {p.stock} {p.unit}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-brand-700 font-mono">
                      {settings.currency} {p.price.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {matchedShops.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">
                <Store className="w-3.5 h-3.5 text-brand-700" /> Registered Shops ({matchedShops.length})
              </div>
              <div className="space-y-1.5">
                {matchedShops.slice(0, 5).map((s) => (
                  <div
                    key={s.id}
                    onClick={() => {
                      setSelectedShopForDetails(s);
                      setActiveView('shops');
                      setIsSearchOpen(false);
                    }}
                    className="flex items-center justify-between p-2.5 rounded-xl hover:bg-amber-50/60 border border-gray-100 cursor-pointer text-xs"
                  >
                    <div>
                      <span className="font-bold text-gray-900">{s.shopName}</span>
                      <span className="text-gray-500 ml-2">({s.city} • {s.ownerName})</span>
                    </div>
                    <span className="font-bold text-brand-700 font-mono">
                      Due: {settings.currency} {s.currentOutstandingBalance.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {matchedWholesale.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">
                <FileSpreadsheet className="w-3.5 h-3.5 text-brand-700" /> Wholesale Orders ({matchedWholesale.length})
              </div>
              <div className="space-y-1.5">
                {matchedWholesale.slice(0, 5).map((w) => (
                  <div
                    key={w.id}
                    onClick={() => {
                      setActiveView('wholesaleOrders');
                      setIsSearchOpen(false);
                    }}
                    className="flex items-center justify-between p-2.5 rounded-xl hover:bg-amber-50/60 border border-gray-100 cursor-pointer text-xs"
                  >
                    <div>
                      <span className="font-bold text-gray-900">{w.invoiceNumber}</span>
                      <span className="text-gray-500 ml-2">({w.shopName})</span>
                    </div>
                    <span className="font-bold text-gray-800 font-mono">
                      {settings.currency} {w.grandTotal.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {matchedSuppliers.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">
                <Truck className="w-3.5 h-3.5 text-brand-700" /> Suppliers ({matchedSuppliers.length})
              </div>
              <div className="space-y-1.5">
                {matchedSuppliers.slice(0, 5).map((s) => (
                  <div
                    key={s.id}
                    onClick={() => {
                      setActiveView('suppliers');
                      setIsSearchOpen(false);
                    }}
                    className="flex items-center justify-between p-2.5 rounded-xl hover:bg-amber-50/60 border border-gray-100 cursor-pointer text-xs"
                  >
                    <div>
                      <span className="font-bold text-gray-900">{s.companyName}</span>
                      <span className="text-gray-500 ml-2">({s.supplierType})</span>
                    </div>
                    <span className="font-bold text-brand-700 font-mono">
                      Payable: {settings.currency} {s.currentOutstandingBalance.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {matchedPurchases.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">
                <ShoppingCart className="w-3.5 h-3.5 text-brand-700" /> Purchase Invoices ({matchedPurchases.length})
              </div>
              <div className="space-y-1.5">
                {matchedPurchases.slice(0, 5).map((p) => (
                  <div
                    key={p.id}
                    onClick={() => {
                      setActiveView('purchases');
                      setIsSearchOpen(false);
                    }}
                    className="flex items-center justify-between p-2.5 rounded-xl hover:bg-amber-50/60 border border-gray-100 cursor-pointer text-xs"
                  >
                    <div>
                      <span className="font-bold text-gray-900">{p.purchaseInvoiceNumber}</span>
                      <span className="text-gray-500 ml-2">({p.supplierName})</span>
                    </div>
                    <span className="font-bold text-gray-800 font-mono">
                      {settings.currency} {p.grandTotal.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {matchedOrders.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">
                <ShoppingBag className="w-3.5 h-3.5 text-brand-700" /> Retail Orders ({matchedOrders.length})
              </div>
              <div className="space-y-1.5">
                {matchedOrders.slice(0, 5).map((o) => (
                  <div
                    key={o.id}
                    onClick={() => {
                      setActiveView('orders');
                      setIsSearchOpen(false);
                    }}
                    className="flex items-center justify-between p-2.5 rounded-xl hover:bg-amber-50/60 border border-gray-100 cursor-pointer text-xs"
                  >
                    <div>
                      <span className="font-bold text-gray-900">{o.id}</span>
                      <span className="text-gray-500 ml-2">({o.customerName})</span>
                    </div>
                    <span className="font-bold text-green-600 font-mono">
                      {settings.currency} {o.total.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {matchedCustomers.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">
                <Users className="w-3.5 h-3.5 text-brand-700" /> Customers ({matchedCustomers.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchedCustomers.slice(0, 4).map((c) => (
                  <div
                    key={c.id}
                    onClick={() => {
                      setActiveView('customers');
                      setIsSearchOpen(false);
                    }}
                    className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-amber-50/60 border border-gray-100 cursor-pointer text-xs"
                  >
                    <div className="w-8 h-8 rounded-full bg-red-100 text-brand-700 font-bold flex items-center justify-center">
                      {c.name.charAt(0)}
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900">{c.name}</p>
                      <p className="text-[10px] text-gray-500">{c.mobile}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {noResults && (
            <div className="text-center py-8 text-gray-400 text-xs">
              No matching records found for &quot;{searchQuery}&quot;.
            </div>
          )}
        </div>

        <div className="px-4 py-2 bg-gray-50 border-t border-gray-200 text-[11px] text-gray-500 flex items-center justify-between">
          <span>
            Press <kbd className="px-1.5 py-0.5 bg-white border rounded font-mono text-[10px] text-gray-600">ESC</kbd> to exit
          </span>
          <span>Pirem Farm Search</span>
        </div>
      </div>
    </div>
  );
};
