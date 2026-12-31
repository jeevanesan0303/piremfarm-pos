import React, { useMemo, useState } from 'react';
import {
  Store,
  Plus,
  Search,
  Edit2,
  Eye,
  Ban,
  CheckCircle2,
  Download,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PaymentTerms, Shop, ShopType } from '../../types';
import { ShopDetailsView } from './ShopDetailsView';
import { exportReportExcel } from '../../utils/reportExport';

const SHOP_TYPES: ShopType[] = [
  'Grocery Shop',
  'Supermarket',
  'Retail Shop',
  'Bakery',
  'Hotel',
  'Restaurant',
  'Distributor',
  'Other',
];

const PAYMENT_TERMS: PaymentTerms[] = [
  'Immediate Payment',
  '7 Days',
  '14 Days',
  '30 Days',
  'Custom',
];

export const ShopsView: React.FC = () => {
  const {
    shops,
    addShop,
    updateShop,
    selectedShopForDetails,
    setSelectedShopForDetails,
    settings,
    currentUser,
  } = useApp();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingShop, setEditingShop] = useState<Shop | null>(null);

  // Form state
  const [shopName, setShopName] = useState('');
  const [shopType, setShopType] = useState<ShopType>('Grocery Shop');
  const [ownerName, setOwnerName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [primaryPhone, setPrimaryPhone] = useState('');
  const [secondaryPhone, setSecondaryPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [creditLimit, setCreditLimit] = useState<number>(150000);
  const [paymentTerms, setPaymentTerms] = useState<PaymentTerms>('14 Days');
  const [openingBalance, setOpeningBalance] = useState<number>(0);
  const [deliveryInfo, setDeliveryInfo] = useState('');
  const [notes, setNotes] = useState('');

  const canManage =
    currentUser?.role === 'Admin' || currentUser?.role === 'Manager';

  const filteredShops = useMemo(() => {
    const q = search.toLowerCase().trim();
    return shops.filter((s) => {
      if (typeFilter !== 'All' && s.shopType !== typeFilter) return false;
      if (statusFilter !== 'All' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.shopName.toLowerCase().includes(q) ||
        s.ownerName.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.primaryPhone.includes(q)
      );
    });
  }, [shops, search, typeFilter, statusFilter]);

  if (selectedShopForDetails) {
    return (
      <ShopDetailsView
        shop={selectedShopForDetails}
        onBack={() => setSelectedShopForDetails(null)}
      />
    );
  }

  const totalOutstanding = shops.reduce(
    (sum, s) => sum + Number(s.currentOutstandingBalance || 0),
    0,
  );

  const openAddModal = () => {
    setEditingShop(null);
    setShopName('');
    setShopType('Grocery Shop');
    setOwnerName('');
    setContactPerson('');
    setPrimaryPhone('');
    setSecondaryPhone('');
    setEmail('');
    setAddress('');
    setCity('');
    setCreditLimit(150000);
    setPaymentTerms('14 Days');
    setOpeningBalance(0);
    setDeliveryInfo('');
    setNotes('');
    setIsModalOpen(true);
  };

  const openEditModal = (s: Shop) => {
    setEditingShop(s);
    setShopName(s.shopName);
    setShopType(s.shopType);
    setOwnerName(s.ownerName);
    setContactPerson(s.contactPerson);
    setPrimaryPhone(s.primaryPhone);
    setSecondaryPhone(s.secondaryPhone || '');
    setEmail(s.email || '');
    setAddress(s.address);
    setCity(s.city);
    setCreditLimit(s.creditLimit);
    setPaymentTerms(s.paymentTerms);
    setOpeningBalance(s.openingOutstandingBalance);
    setDeliveryInfo(s.deliveryInfo || '');
    setNotes(s.notes || '');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingShop) {
      await updateShop(editingShop.id, {
        shopName: shopName.trim(),
        shopType,
        ownerName: ownerName.trim(),
        contactPerson: contactPerson.trim() || ownerName.trim(),
        primaryPhone: primaryPhone.trim(),
        secondaryPhone: secondaryPhone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim(),
        city: city.trim(),
        creditLimit: Number(creditLimit) || 0,
        paymentTerms,
        deliveryInfo: deliveryInfo.trim() || undefined,
        notes: notes.trim() || undefined,
      });
    } else {
      await addShop({
        shopName: shopName.trim(),
        shopType,
        ownerName: ownerName.trim(),
        contactPerson: contactPerson.trim() || ownerName.trim(),
        primaryPhone: primaryPhone.trim(),
        secondaryPhone: secondaryPhone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim(),
        city: city.trim(),
        registrationDate: new Date().toISOString().slice(0, 10),
        creditLimit: Number(creditLimit) || 0,
        paymentTerms,
        openingOutstandingBalance: Number(openingBalance) || 0,
        deliveryInfo: deliveryInfo.trim() || undefined,
        notes: notes.trim() || undefined,
        status: 'Active',
      });
    }
    setIsModalOpen(false);
  };

  const handleExport = () => {
    exportReportExcel({
      reportName: 'Prem_Farm_Registered_Shops',
      storeName: settings.storeName,
      period: new Date().toISOString().slice(0, 10),
      currency: settings.currency,
      columns: [
        { key: 'name', label: 'Shop Name' },
        { key: 'type', label: 'Type' },
        { key: 'owner', label: 'Owner' },
        { key: 'phone', label: 'Phone' },
        { key: 'city', label: 'City' },
        { key: 'terms', label: 'Terms' },
        { key: 'creditLimit', label: 'Credit Limit' },
        { key: 'outstanding', label: 'Outstanding Balance' },
        { key: 'status', label: 'Status' },
      ],
      rows: filteredShops.map((s) => ({
        name: s.shopName,
        type: s.shopType,
        owner: s.ownerName,
        phone: s.primaryPhone,
        city: s.city,
        terms: s.paymentTerms,
        creditLimit: s.creditLimit,
        outstanding: s.currentOutstandingBalance,
        status: s.status,
      })),
    });
  };

  return (
    <div className="p-6 space-y-5 bg-[#FFFBEB] min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <Store className="w-6 h-6 text-brand-700" />
            Registered Wholesale Shops
          </h1>
          <p className="text-xs text-gray-600 mt-0.5">
            Manage grocery shops, supermarkets, bakeries, hotels and wholesale credit accounts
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
          {canManage && (
            <button
              type="button"
              onClick={openAddModal}
              className="px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-bold hover:bg-brand-800 flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" /> Add Registered Shop
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-200">
          <p className="text-xs text-gray-500 font-semibold">Total Registered Shops</p>
          <p className="text-xl font-extrabold text-gray-900 mt-1">{shops.length}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200">
          <p className="text-xs text-gray-500 font-semibold">Active Wholesale Accounts</p>
          <p className="text-xl font-extrabold text-green-700 mt-1">
            {shops.filter((s) => s.status === 'Active').length}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200">
          <p className="text-xs text-gray-500 font-semibold">Total Shop Receivable</p>
          <p className="text-xl font-extrabold font-mono text-brand-700 mt-1">
            {settings.currency} {totalOutstanding.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
          </p>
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
              placeholder="Search shop name, owner, city or phone..."
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
            />
          </div>
          <div className="flex gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold"
            >
              <option value="All">All Shop Types</option>
              {SHOP_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold"
            >
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px] border-b border-gray-200">
              <tr>
                <th className="p-3">Shop Name</th>
                <th className="p-3">Type</th>
                <th className="p-3">Owner &amp; Phone</th>
                <th className="p-3">City / Area</th>
                <th className="p-3">Terms</th>
                <th className="p-3 text-right">Credit Limit</th>
                <th className="p-3 text-right">Outstanding</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredShops.map((s) => (
                <tr key={s.id} className="hover:bg-amber-50/40">
                  <td className="p-3 font-bold text-gray-900">{s.shopName}</td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                      {s.shopType}
                    </span>
                  </td>
                  <td className="p-3">
                    <p className="font-semibold text-gray-800">{s.ownerName}</p>
                    <p className="text-[10px] text-gray-500">{s.primaryPhone}</p>
                  </td>
                  <td className="p-3 text-gray-600">{s.city}</td>
                  <td className="p-3">{s.paymentTerms}</td>
                  <td className="p-3 text-right font-mono">
                    {settings.currency} {s.creditLimit.toLocaleString()}
                  </td>
                  <td className="p-3 text-right font-mono font-bold text-brand-700">
                    {settings.currency} {s.currentOutstandingBalance.toLocaleString()}
                  </td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        s.status === 'Active'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {s.status}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedShopForDetails(s)}
                        title="View Shop Profile & Statement"
                        className="p-1.5 rounded-lg bg-amber-50 text-amber-900 hover:bg-amber-100 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            className="p-1.5 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateShop(s.id, {
                                status: s.status === 'Active' ? 'Inactive' : 'Active',
                              })
                            }
                            className="p-1.5 rounded-lg bg-red-50 text-brand-700 hover:bg-red-100 cursor-pointer"
                          >
                            {s.status === 'Active' ? (
                              <Ban className="w-3.5 h-3.5" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Shop Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white w-full max-w-2xl rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-base font-extrabold text-gray-900">
                {editingShop ? 'Edit Registered Shop' : 'Register New Wholesale Shop'}
              </h3>
              <button type="button" onClick={() => setIsModalOpen(false)}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Shop Name *</label>
                <input
                  type="text"
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Shop Type *</label>
                <select
                  value={shopType}
                  onChange={(e) => setShopType(e.target.value as ShopType)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                >
                  {SHOP_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Owner Name *</label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Contact Person</label>
                <input
                  type="text"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Primary Phone *</label>
                <input
                  type="text"
                  required
                  value={primaryPhone}
                  onChange={(e) => setPrimaryPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Secondary Phone</label>
                <input
                  type="text"
                  value={secondaryPhone}
                  onChange={(e) => setSecondaryPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">City / Area *</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-gray-700 block mb-1">Address *</label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Credit Limit ({settings.currency})</label>
                <input
                  type="number"
                  min={0}
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Payment Terms</label>
                <select
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value as PaymentTerms)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                >
                  {PAYMENT_TERMS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              {!editingShop && (
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Opening Outstanding Balance</label>
                  <input
                    type="number"
                    min={0}
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono"
                  />
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="font-bold text-gray-700 block mb-1">Delivery Information</label>
                <input
                  type="text"
                  value={deliveryInfo}
                  onChange={(e) => setDeliveryInfo(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-gray-700 block mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-brand-700 text-white text-xs font-bold hover:bg-brand-800"
              >
                {editingShop ? 'Save Changes' : 'Register Shop'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
