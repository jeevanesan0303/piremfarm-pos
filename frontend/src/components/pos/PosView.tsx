import {saleLineAmount} from '../../utils/salePricing';
import {confirmAction,alertError} from '../../lib/alerts';
import React, { useMemo, useState } from 'react';
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Search,
  Users,
  UserPlus,
  X,
  Check,
  Store,
  AlertTriangle,
  PauseCircle,
  PlayCircle,
  Scale,
  Egg,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getAvailableStock,
  getStockStatusLabel,
  getUnitFactorToBase,
  formatStockQty,
} from '../../services/inventoryService';
import { Product, SellingUnit } from '../../types';

const ProductThumb = ({
  src,
  alt,
  className,
}: {
  src?: string | null;
  alt: string;
  className: string;
}) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-gold-100 text-brand-700 font-bold text-xs`}
      >
        {alt.slice(0, 2).toUpperCase()}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
};

export const PosView: React.FC = () => {
  const {
    products,
    categories,
    cart,
    posSaleType,
    setPosSaleType,
    selectedShop,
    setSelectedShop,
    shops,
    cartDiscount,
    setCartDiscount,
    addToCart,
    updateCartQuantity,
    updateCartItemUnit,
    removeFromCart,
    clearCart,
    setIsPaymentModalOpen,
    settings,
    selectedCustomer,
    setSelectedCustomer,
    customers,
    addCustomer,
    getProductPrice,
    currentUser,
    cashierPermissions,
    heldOrders,
    holdCurrentCart,
    resumeHeldOrder,
    deleteHeldOrder,
  } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [posSearch, setPosSearch] = useState('');
  const [customerSearchText, setCustomerSearchText] = useState('');
  const [shopSearchText, setShopSearchText] = useState('');
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const [isShopDropdownOpen, setIsShopDropdownOpen] = useState(false);
  const [isAddCustomerModalOpen, setIsAddCustomerModalOpen] = useState(false);
  const [isHeldModalOpen, setIsHeldModalOpen] = useState(false);
  const [isHoldPromptOpen, setIsHoldPromptOpen] = useState(false);
  const [holdNote, setHoldNote] = useState('');

  const [newCustName, setNewCustName] = useState('');
  const [newCustMobile, setNewCustMobile] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [mobileError, setMobileError] = useState('');

  const canDiscount =
    currentUser?.role === 'Admin' || Boolean(cashierPermissions.discounts);
  const canHold =
    currentUser?.role === 'Admin' || Boolean(cashierPermissions.holdBills);

  const activeProducts = useMemo(
    () => products.filter((p) => p.status === 'Active'),
    [products],
  );

  const filteredProducts = useMemo(() => {
    const q = posSearch.toLowerCase().trim();
    return activeProducts.filter((p) => {
      const matchesCat =
        selectedCategory === 'All' || p.category === selectedCategory;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, selectedCategory, posSearch]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearchText.toLowerCase().trim();
    return customers.filter(
      (c) =>
        c.status === 'Active' &&
        (!q || c.name.toLowerCase().includes(q) || c.mobile.includes(q)),
    );
  }, [customers, customerSearchText]);

  const activeShops = useMemo(() => {
    const q = shopSearchText.toLowerCase().trim();
    return shops.filter(
      (s) =>
        s.status === 'Active' &&
        (!q ||
          s.shopName.toLowerCase().includes(q) ||
          s.ownerName.toLowerCase().includes(q) ||
          s.city.toLowerCase().includes(q) ||
          s.primaryPhone.includes(q)),
    );
  }, [shops, shopSearchText]);

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = posSearch.trim().toLowerCase();
    if (!q) return;
    const exact = activeProducts.find(
      (p) => p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q,
    );
    if (exact) {
      handleAddProduct(exact);
      setPosSearch('');
    }
  };

  const handleAddProduct = (product: Product) => {
    const defaultUnit: SellingUnit =
      product.allowedSellingUnits?.[0] || product.unit;
    const factor = getUnitFactorToBase(product, defaultUnit);
    const available = getAvailableStock(product, products);

    // Check existing cart qty for same canonical product
    const canonicalId = product.linkedStockProductId || product.id;
    const alreadyInCartBase = cart
      .filter((c) => (c.product.linkedStockProductId || c.product.id) === canonicalId)
      .reduce(
        (sum, c) =>
          sum +
          (c.baseQuantity ??
            c.quantity *
              getUnitFactorToBase(c.product, c.sellingUnit || c.product.unit)),
        0,
      );

    if (alreadyInCartBase + factor > available) {
      void alertError(
        `Insufficient stock for ${product.name}. Available: ${formatStockQty(available, product.unit)}`,
      );
      return;
    }

    addToCart(product, 1, defaultUnit);
  };

  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setMobileError('');
    const name = newCustName.trim();
    const mobile = newCustMobile.replace(/\D/g, '');
    if (!name) return;
    if (!/^07\d{8}$/.test(mobile)) {
      setMobileError('Enter a valid 10-digit Sri Lankan mobile starting with 07.');
      return;
    }
    if (customers.some((c) => c.mobile.replace(/\D/g, '') === mobile)) {
      setMobileError('A customer with this phone number already exists.');
      return;
    }
    await addCustomer({
      name,
      mobile,
      email: '',
      dob: '',
      address: newCustAddress.trim(),
      status: 'Active',
    });
    setNewCustName('');
    setNewCustMobile('');
    setNewCustAddress('');
    setIsAddCustomerModalOpen(false);
  };

  const subtotal = Math.round(
    cart.reduce((sum, item) => sum + saleLineAmount(item), 0) * 100,
  ) / 100;
  const total = Math.max(0, Math.round((subtotal - cartDiscount) * 100) / 100);

  // Stock validation across cart
  const stockErrors = useMemo(() => {
    const map = new Map<string, { name: string; req: number; avail: number; unit: string }>();
    for (const item of cart) {
      const unit = item.sellingUnit || item.product.unit;
      const baseQty = item.baseQuantity ?? item.quantity * getUnitFactorToBase(item.product, unit);
      const canonicalId = item.product.linkedStockProductId || item.product.id;
      const canonicalProd = products.find((p) => p.id === canonicalId) || item.product;
      const avail = getAvailableStock(canonicalProd, products);
      const prev = map.get(canonicalId);
      if (prev) {
        prev.req += baseQty;
      } else {
        map.set(canonicalId, {
          name: canonicalProd.name,
          req: baseQty,
          avail,
          unit: canonicalProd.unit,
        });
      }
    }
    return Array.from(map.values()).filter((v) => v.req > v.avail);
  }, [cart, products]);

  const handleCheckout = () => {
    if (cart.length === 0) return;
    if (posSaleType === 'Wholesale' && !selectedShop) {
      void alertError('Please select a Registered Shop for wholesale checkout.');
      return;
    }
    if (stockErrors.length > 0) {
      const first = stockErrors[0];
      void alertError(
        `Insufficient stock for ${first.name}. Available: ${first.avail} ${first.unit}, Requested: ${first.req} ${first.unit}.`,
      );
      return;
    }
    setIsPaymentModalOpen(true);
  };

  return (
    <div className="flex flex-col lg:flex-row h-full bg-[#FFFBEB] overflow-hidden">
      {/* LEFT: PRODUCTS CATALOG */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden p-4 gap-3">
        {/* Search & Hold Bar */}
        <div className="flex flex-wrap items-center gap-2.5 bg-white p-3 rounded-2xl border border-gray-200 shadow-2xs">
          <div className="relative flex-1 min-w-55">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={posSearch}
              onChange={(e) => setPosSearch(e.target.value)}
              onKeyDown={handleBarcodeEnter}
              placeholder="Search chicken, eggs, SKU or scan barcode (Press Enter)..."
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
            />
          </div>

          {canHold && (
            <button
              type="button"
              onClick={() => setIsHeldModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FEF9C3] text-brand-900 border border-yellow-300 text-xs font-bold hover:bg-gold-400 transition-colors cursor-pointer"
            >
              <PlayCircle className="w-4 h-4" />
              Held Sales ({heldOrders.length})
            </button>
          )}
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-brand-700 text-white shadow-xs'
                : 'bg-white text-gray-700 border border-gray-200 hover:bg-red-50'
            }`}
          >
            All Products ({activeProducts.length})
          </button>
          {categories
            .filter((c) => c.status === 'Active')
            .map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.name)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategory === cat.name
                    ? 'bg-brand-700 text-white shadow-xs'
                    : 'bg-white text-gray-700 border border-gray-200 hover:bg-red-50'
                }`}
              >
                {cat.name}
              </button>
            ))}
        </div>

        {/* Product Grid */}
        <div className="flex-1 overflow-y-auto pr-1">
          {filteredProducts.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 text-sm py-12">
              <ShoppingBag className="w-10 h-10 mb-2 opacity-40" />
              <p>No poultry products match your filter.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 pb-4">
              {filteredProducts.map((product) => {
                const available = getAvailableStock(product, products);
                const status = getStockStatusLabel(product, products);
                const displayPrice = getProductPrice(product);
                const isOut = available <= 0;

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={isOut}
                    onClick={() => handleAddProduct(product)}
                    className={`group text-left bg-white rounded-2xl border p-3 flex flex-col justify-between transition-all ${
                      isOut
                        ? 'opacity-55 border-gray-200 cursor-not-allowed'
                        : 'border-gray-200 hover:border-brand-700 hover:shadow-md cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="relative mb-2.5">
                        <ProductThumb
                          src={product.image}
                          alt={product.name}
                          className="w-full h-24 object-cover rounded-xl"
                        />
                        {status === 'Low Stock' && (
                          <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold flex items-center gap-0.5 border border-amber-300">
                            <AlertTriangle className="w-2.5 h-2.5" /> Low
                          </span>
                        )}
                        {isOut && (
                          <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold border border-red-200">
                            Out of Stock
                          </span>
                        )}
                      </div>
                      <h3 className="text-xs font-bold text-gray-900 line-clamp-2 leading-snug">
                        {product.name}
                      </h3>
                      <p className="text-[10px] text-gray-500 mt-0.5">
                        {product.category}
                      </p>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-gray-100 flex items-end justify-between gap-1">
                      <div>
                        <p className="text-xs font-extrabold text-brand-700 font-mono">
                          {settings.currency} {displayPrice.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                        </p>
                        <p className="text-[10px] text-gray-500">
                          per {product.allowedSellingUnits?.[0] || product.unit}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                          isOut
                            ? 'bg-red-50 text-red-600'
                            : status === 'Low Stock'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-green-50 text-green-700'
                        }`}
                      >
                        {formatStockQty(available, product.unit)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT: CART & CHECKOUT PANEL */}
      <div className="w-full lg:w-102.5 xl:w-110 bg-white border-t lg:border-t-0 lg:border-l border-gray-200 flex flex-col shrink-0 h-[55vh] lg:h-full">
        {/* Sales Type Selector */}
        <div className="p-3 border-b border-gray-200 bg-[#FFFBEB]/60 space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5 bg-gray-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setPosSaleType('Retail')}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                posSaleType === 'Retail'
                  ? 'bg-brand-700 text-white shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" /> Retail Sale
            </button>
            <button
              type="button"
              onClick={() => setPosSaleType('Wholesale')}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                posSaleType === 'Wholesale'
                  ? 'bg-gold-400 text-brand-900 shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Store className="w-3.5 h-3.5" /> Wholesale Sale
            </button>
          </div>

          {/* Retail Customer Picker OR Wholesale Registered Shop Picker */}
          {posSaleType === 'Retail' ? (
            <div className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <button
                  type="button"
                  onClick={() => setIsCustomerDropdownOpen((o) => !o)}
                  className="w-full flex items-center justify-between px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 hover:border-brand-700 cursor-pointer"
                >
                  <span className="flex items-center gap-2 truncate">
                    <Users className="w-3.5 h-3.5 text-brand-700" />
                    {selectedCustomer ? selectedCustomer.name : 'Walk-in Customer'}
                  </span>
                  <span className="text-[10px] text-gray-400">
                    {selectedCustomer ? selectedCustomer.mobile : 'Change'}
                  </span>
                </button>

                {isCustomerDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-xl z-30 p-2 space-y-1.5 max-h-56 overflow-y-auto">
                    <input
                      type="text"
                      value={customerSearchText}
                      onChange={(e) => setCustomerSearchText(e.target.value)}
                      placeholder="Search customer name or phone..."
                      className="w-full px-2.5 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCustomer(null);
                        setIsCustomerDropdownOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-red-50 font-semibold text-gray-700"
                    >
                      Walk-in Customer (Default)
                    </button>
                    {filteredCustomers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCustomer(c);
                          setIsCustomerDropdownOpen(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-red-50 flex justify-between items-center"
                      >
                        <span className="font-semibold text-gray-900">{c.name}</span>
                        <span className="text-[10px] text-gray-500">{c.mobile}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsAddCustomerModalOpen(true)}
                title="Add Retail Customer"
                className="p-2 rounded-xl bg-red-50 text-brand-700 border border-red-200 hover:bg-red-100 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="space-y-2 relative">
              <button
                type="button"
                onClick={() => setIsShopDropdownOpen((o) => !o)}
                className="w-full flex items-center justify-between px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs font-bold text-gray-900 hover:border-brand-700 cursor-pointer"
              >
                <span className="flex items-center gap-2 truncate">
                  <Store className="w-3.5 h-3.5 text-brand-700" />
                  {selectedShop ? selectedShop.shopName : 'Select Registered Shop *'}
                </span>
                <span className="text-[10px] text-gray-500">
                  {selectedShop ? selectedShop.city : 'Required'}
                </span>
              </button>

              {isShopDropdownOpen && (
                <div className="absolute left-0 right-0 top-10 bg-white border border-gray-200 rounded-xl shadow-xl z-30 p-2 space-y-1.5 max-h-60 overflow-y-auto">
                  <input
                    type="text"
                    value={shopSearchText}
                    onChange={(e) => setShopSearchText(e.target.value)}
                    placeholder="Search registered shop..."
                    className="w-full px-2.5 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg focus:outline-none"
                  />
                  {activeShops.map((shop) => (
                    <button
                      key={shop.id}
                      type="button"
                      onClick={() => {
                        setSelectedShop(shop);
                        setIsShopDropdownOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-2 text-xs rounded-lg hover:bg-amber-50 border-b border-gray-50 last:border-0"
                    >
                      <div className="flex justify-between font-bold text-gray-900">
                        <span>{shop.shopName}</span>
                        <span className="text-brand-700">
                          Due: {settings.currency} {shop.currentOutstandingBalance.toLocaleString()}
                        </span>
                      </div>
                      <div className="text-[10px] text-gray-500">
                        {shop.ownerName} • {shop.primaryPhone} • {shop.paymentTerms}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {selectedShop && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] space-y-1">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Owner:</span>
                    <span className="font-bold text-gray-900">
                      {selectedShop.ownerName} ({selectedShop.primaryPhone})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Outstanding / Credit Limit:</span>
                    <span className="font-bold text-brand-700">
                      {settings.currency} {selectedShop.currentOutstandingBalance.toLocaleString()} /{' '}
                      {selectedShop.creditLimit.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Available Credit / Terms:</span>
                    <span className="font-bold text-green-700">
                      {settings.currency}{' '}
                      {Math.max(
                        0,
                        selectedShop.creditLimit - selectedShop.currentOutstandingBalance,
                      ).toLocaleString()}{' '}
                      ({selectedShop.paymentTerms})
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 text-xs py-10">
              <ShoppingBag className="w-8 h-8 mb-2 opacity-40" />
              <p>Cart is empty. Select chicken or eggs to begin.</p>
            </div>
          ) : (
            cart.map((item) => {
              const unit = item.sellingUnit || item.product.unit;
              const isWeighted = item.product.unit === 'kg';
              const availableUnits = item.product.allowedSellingUnits || [item.product.unit];
              const baseQty =
                item.baseQuantity ??
                item.quantity * getUnitFactorToBase(item.product, unit);

              return (
                <div
                  key={`${item.product.id}-${unit}`}
                  className="p-2.5 rounded-xl border border-gray-200 bg-white space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-gray-900 truncate">
                        {item.product.name}
                      </p>
                      <p className="text-[11px] text-gray-500">
                        {settings.currency} {item.price.toFixed(2)} / {unit}
                        {unit !== item.product.unit && (
                          <span className="ml-1.5 text-brand-700 font-semibold">
                            (= {baseQty} {item.product.unit})
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.product.id)}
                      className="text-gray-400 hover:text-red-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    {/* Unit Switcher (Eggs: Piece/Dozen/Tray, Chicken: kg/g) */}
                    {availableUnits.length > 1 ? (
                      <div className="flex items-center gap-1">
                        {item.product.unit === 'Piece' ? (
                          <Egg className="w-3.5 h-3.5 text-amber-500" />
                        ) : (
                          <Scale className="w-3.5 h-3.5 text-brand-700" />
                        )}
                        <select
                          value={unit}
                          onChange={(e) =>
                            updateCartItemUnit(
                              item.product.id,
                              e.target.value as SellingUnit,
                            )
                          }
                          className="text-[11px] font-bold bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 text-gray-800 focus:outline-none"
                        >
                          {availableUnits.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <span className="text-[11px] font-semibold text-gray-500 px-2 py-0.5 bg-gray-100 rounded-md">
                        {unit}
                      </span>
                    )}

                    {/* Quantity / Decimal Weight Input */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateCartQuantity(
                            item.product.id,
                            Math.max(0, item.quantity - (isWeighted ? 0.25 : 1)),
                            unit,
                          )
                        }
                        className="w-6 h-6 rounded-lg bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-700 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>

                      <input
                        type="number"
                        step={isWeighted ? '0.001' : '1'}
                        min={isWeighted ? '0.001' : '1'}
                        value={item.quantity}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          if (!Number.isNaN(val) && val > 0) {
                            updateCartQuantity(item.product.id, val, unit);
                          }
                        }}
                        className="w-16 text-center text-xs font-bold border border-gray-200 rounded-lg py-1 font-mono focus:outline-none focus:ring-1 focus:ring-[#B91C1C]"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          updateCartQuantity(
                            item.product.id,
                            item.quantity + (isWeighted ? 0.25 : 1),
                            unit,
                          )
                        }
                        className="w-6 h-6 rounded-lg bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-700 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="text-right min-w-19.5">
                      <span className="text-xs font-extrabold text-gray-900 font-mono">
                        {settings.currency} {(saleLineAmount(item)).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Cart Footer & Totals */}
        <div className="p-3.5 border-t border-gray-200 bg-gray-50 space-y-2.5">
          {stockErrors.length > 0 && (
            <div className="p-2 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-700 font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Insufficient stock: {stockErrors[0].name} (Avail: {stockErrors[0].avail}{' '}
                {stockErrors[0].unit})
              </span>
            </div>
          )}

          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-gray-600">
              <span>Subtotal</span>
              <span className="font-mono font-semibold">
                {settings.currency} {subtotal.toFixed(2)}
              </span>
            </div>

            {canDiscount && (
              <div className="flex items-center justify-between text-gray-600">
                <span>Manual Discount</span>
                <input
                  type="number"
                  min={0}
                  max={subtotal}
                  step="0.01"
                  value={cartDiscount}
                  onChange={(e) =>
                    setCartDiscount(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-24 text-right px-2 py-1 text-xs font-mono bg-white border border-gray-200 rounded-lg"
                />
              </div>
            )}

            <div className="flex justify-between text-base font-extrabold text-gray-900 pt-1.5 border-t border-gray-200">
              <span>Grand Total</span>
              <span className="text-brand-700 font-mono">
                {settings.currency} {total.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={clearCart}
              className="py-2.5 rounded-xl border border-gray-300 bg-white text-gray-700 text-xs font-bold hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
            >
              Clear
            </button>
            {canHold && (
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => setIsHoldPromptOpen(true)}
                className="py-2.5 rounded-xl bg-gold-400 text-brand-900 text-xs font-bold hover:bg-gold-500 disabled:opacity-40 flex items-center justify-center gap-1 cursor-pointer"
              >
                <PauseCircle className="w-3.5 h-3.5" /> Hold
              </button>
            )}
            <button
              type="button"
              disabled={cart.length === 0 || stockErrors.length > 0}
              onClick={handleCheckout}
              className={`${
                canHold ? 'col-span-1' : 'col-span-2'
              } py-2.5 rounded-xl bg-brand-700 text-white text-xs font-bold hover:bg-brand-800 disabled:opacity-40 flex items-center justify-center gap-1 cursor-pointer shadow-sm`}
            >
              <Check className="w-4 h-4" /> Checkout
            </button>
          </div>
        </div>
      </div>

      {/* Quick Add Customer Modal */}
      {isAddCustomerModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleQuickAddCustomer}
            className="bg-white w-full max-w-sm rounded-2xl p-5 space-y-3 shadow-xl border border-gray-200"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-gray-900">Add Retail Customer</h3>
              <button
                type="button"
                onClick={() => setIsAddCustomerModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Name *</label>
              <input
                type="text"
                required
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Phone Number *</label>
              <input
                type="text"
                required
                placeholder="07XXXXXXXX"
                value={newCustMobile}
                onChange={(e) => setNewCustMobile(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
              />
              {mobileError && (
                <p className="text-[11px] text-red-600 mt-1">{mobileError}</p>
              )}
            </div>
            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Address (Optional)</label>
              <input
                type="text"
                value={newCustAddress}
                onChange={(e) => setNewCustAddress(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-brand-700 text-white text-xs font-bold hover:bg-brand-800"
            >
              Save Customer
            </button>
          </form>
        </div>
      )}

      {/* Hold Prompt */}
      {isHoldPromptOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-5 space-y-3 shadow-xl">
            <h3 className="text-sm font-bold text-gray-900">Hold Current Sale</h3>
            <input
              type="text"
              placeholder="Optional note (e.g., Customer picking more items)"
              value={holdNote}
              onChange={(e) => setHoldNote(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
            />
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setIsHoldPromptOpen(false)}
                className="px-3 py-2 rounded-xl border border-gray-200 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  holdCurrentCart(holdNote);
                  setHoldNote('');
                  setIsHoldPromptOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-bold"
              >
                Hold Sale
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Held Orders Modal */}
      {isHeldModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl p-5 space-y-3 shadow-xl max-h-[80vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-gray-900">Held Sales ({heldOrders.length})</h3>
              <button
                type="button"
                onClick={() => setIsHeldModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {heldOrders.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-6">No held sales.</p>
            ) : (
              heldOrders.map((h) => (
                <div
                  key={h.id}
                  className="p-3 rounded-xl border border-gray-200 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-xs font-bold text-gray-900">
                      {h.customer?.name || 'Walk-in'} • {h.items.length} items
                    </p>
                    <p className="text-[11px] text-gray-500">
                      {h.time} • {h.notes}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        resumeHeldOrder(h.id);
                        setIsHeldModalOpen(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-gold-400 text-brand-900 text-xs font-bold"
                    >
                      Resume
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteHeldOrder(h.id)}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
