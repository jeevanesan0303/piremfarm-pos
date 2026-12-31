import {confirmAction,alertError} from '../../lib/alerts';
import React, { useMemo, useState } from 'react';
import {
  Truck,
  Plus,
  Edit2,
  Eye,
  X,
  Search,
  Download,
  FileText,
  Printer,
  CheckCircle2,
  Ban, Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  PaymentTerms,
  Supplier,
  SupplierPaymentType,
  SupplierType,
} from '../../types';
import { exportReportExcel } from '../../utils/reportExport';

const SUPPLIER_TYPES: SupplierType[] = [
  'Chicken Farm',
  'Egg Farm',
  'Poultry Distributor',
  'Frozen Meat Supplier',
  'Other',
];

const PAYMENT_TERMS: PaymentTerms[] = [
  'Immediate Payment',
  '7 Days',
  '14 Days',
  '30 Days',
  'Custom',
];

export const SuppliersView: React.FC = () => {
  const {
    suppliers,
    purchases,
    supplierPayments,
    addSupplier,
    updateSupplier, deleteSupplier,
    settings,
    currentUser,
  } = useApp();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [viewingSupplier, setViewingSupplier] = useState<Supplier | null>(null);
  const [profileTab, setProfileTab] = useState<'overview' | 'purchases' | 'payments' | 'statement'>('overview');

  // Form state
  const [supplierName, setSupplierName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [owner, setOwner] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [supplierType, setSupplierType] = useState<SupplierType>('Chicken Farm');
  const [products, setProducts] = useState('');
  const [quantitySupplied, setQuantitySupplied] = useState('');
  const [buyingPrice, setBuyingPrice] = useState<number>(0);
  const [paymentTerms, setPaymentTerms] = useState<PaymentTerms>('14 Days');
  const [creditLimit, setCreditLimit] = useState<number>(300000);
  const [openingBalance, setOpeningBalance] = useState<number>(0);
  const [notes, setNotes] = useState('');

  const canManage =
    currentUser?.role === 'Admin' ||
    currentUser?.role === 'Manager' ||
    currentUser?.role === 'Stock Keeper';

  const filteredSuppliers = useMemo(() => {
    const q = search.toLowerCase().trim();
    return suppliers.filter((s) => {
      if (typeFilter !== 'All' && s.supplierType !== typeFilter) return false;
      if (statusFilter !== 'All' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.companyName.toLowerCase().includes(q) ||
        (s.supplierName || '').toLowerCase().includes(q) ||
        s.owner.toLowerCase().includes(q) ||
        s.products.toLowerCase().includes(q) ||
        s.phone.includes(q)
      );
    });
  }, [suppliers, search, typeFilter, statusFilter]);

  const totalPayable = useMemo(
    () => suppliers.reduce((sum, s) => sum + Number(s.currentOutstandingBalance || 0), 0),
    [suppliers],
  );

  const openAddModal = () => {
    setEditingSupplier(null);
    setSupplierName('');
    setCompanyName('');
    setOwner('');
    setContactPerson('');
    setPhone('');
    setEmail('');
    setAddress('');
    setSupplierType('Chicken Farm');
    setProducts('');
    setQuantitySupplied('');
    setBuyingPrice(0);
    setPaymentTerms('14 Days');
    setCreditLimit(300000);
    setOpeningBalance(0);
    setNotes('');
    setIsModalOpen(true);
  };

  const openEditModal = (s: Supplier) => {
    setEditingSupplier(s);
    setSupplierName(s.supplierName || s.companyName);
    setCompanyName(s.companyName);
    setOwner(s.owner);
    setContactPerson(s.contactPerson || s.owner);
    setPhone(s.phone);
    setEmail(s.email);
    setAddress(s.address);
    setSupplierType(s.supplierType || 'Chicken Farm');
    setProducts(s.products);
    setQuantitySupplied(s.quantitySupplied);
    setBuyingPrice(s.buyingPrice);
    setPaymentTerms(s.paymentTerms || '14 Days');
    setCreditLimit(s.creditLimit || 0);
    setOpeningBalance(s.openingOutstandingBalance || 0);
    setNotes(s.notes || '');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      supplierName: supplierName.trim() || companyName.trim(),
      companyName: companyName.trim(),
      owner: owner.trim(),
      contactPerson: contactPerson.trim() || owner.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      supplierType,
      products: products.trim(),
      quantitySupplied: quantitySupplied.trim(),
      buyingPrice: Number(buyingPrice) || 0,
      paymentTerms,
      creditLimit: Number(creditLimit) || 0,
      openingOutstandingBalance: Number(openingBalance) || 0,
      paymentType: 'Pending' as SupplierPaymentType,
      notes: notes.trim(),
    };

    try{if(editingSupplier)await updateSupplier(editingSupplier.id,payload);else await addSupplier(payload);setIsModalOpen(false);}catch{/* Central SweetAlert reports the failed save. */}
  };

  const handleToggleStatus = async (s: Supplier) => {
    if(!await confirmAction((s.status==='Active'?'Deactivate ':'Activate ')+s.companyName+'?'))return;
    try{await updateSupplier(s.id,{status:s.status==='Active'?'Inactive':'Active'});}catch{}
  };

  const handleRemove=async(s:Supplier)=>{
    if(!await confirmAction('Delete '+s.companyName+'? Suppliers with outstanding balances, purchases or other linked records will be deactivated instead.','Delete supplier'))return;
    try{await deleteSupplier(s.id);}catch{}
  };
  const handleExport = () => {
    exportReportExcel({
      reportName: 'Prem_Farm_Suppliers',
      storeName: settings.storeName,
      period: new Date().toISOString().slice(0, 10),
      currency: settings.currency,
      columns: [
        { key: 'name', label: 'Supplier Name' },
        { key: 'type', label: 'Type' },
        { key: 'owner', label: 'Owner' },
        { key: 'phone', label: 'Phone' },
        { key: 'products', label: 'Supplied Products' },
        { key: 'terms', label: 'Payment Terms' },
        { key: 'purchases', label: 'Total Purchases' },
        { key: 'payments', label: 'Total Payments' },
        { key: 'outstanding', label: 'Outstanding Payable' },
        { key: 'status', label: 'Status' },
      ],
      rows: filteredSuppliers.map((s) => ({
        name: s.companyName,
        type: s.supplierType,
        owner: s.owner,
        phone: s.phone,
        products: s.products,
        terms: s.paymentTerms,
        purchases: s.totalPurchases,
        payments: s.totalPayments,
        outstanding: s.currentOutstandingBalance,
        status: s.status,
      })),
    });
  };

  const supplierPurchases = viewingSupplier
    ? purchases.filter((p) => p.supplierId === viewingSupplier.id)
    : [];
  const supplierPays = viewingSupplier
    ? supplierPayments.filter((p) => p.supplierId === viewingSupplier.id)
    : [];

  return (
    <div className="p-6 space-y-5 bg-[#FFFBEB] min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <Truck className="w-6 h-6 text-brand-700" />
            Poultry &amp; Egg Suppliers
          </h1>
          <p className="text-xs text-gray-600 mt-0.5">
            Manage chicken farms, egg farms, distributors, credit terms and payable balances
          </p>
        </div>

        <div className="flex items-center gap-2">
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
              <Plus className="w-4 h-4" /> Add Supplier
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500">Total Suppliers</p>
          <p className="text-xl font-extrabold text-gray-900 mt-1">{suppliers.length}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500">Active Suppliers</p>
          <p className="text-xl font-extrabold text-green-700 mt-1">
            {suppliers.filter((s) => s.status === 'Active').length}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500">Total Supplier Payable</p>
          <p className="text-xl font-extrabold text-brand-700 font-mono mt-1">
            {settings.currency} {totalPayable.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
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
              placeholder="Search supplier, farm, owner, products..."
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
            />
          </div>
          <div className="flex gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold"
            >
              <option value="All">All Types</option>
              {SUPPLIER_TYPES.map((t) => (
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
                <th className="p-3">Supplier / Farm</th>
                <th className="p-3">Type</th>
                <th className="p-3">Contact</th>
                <th className="p-3">Supplied Products</th>
                <th className="p-3">Terms</th>
                <th className="p-3 text-right">Total Purchases</th>
                <th className="p-3 text-right">Outstanding Payable</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredSuppliers.map((s) => (
                <tr key={s.id} className="hover:bg-amber-50/40">
                  <td className="p-3">
                    <p className="font-bold text-gray-900">{s.companyName}</p>
                    <p className="text-[10px] text-gray-500">{s.address}</p>
                  </td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                      {s.supplierType}
                    </span>
                  </td>
                  <td className="p-3">
                    <p className="font-semibold text-gray-800">{s.owner}</p>
                    <p className="text-[10px] text-gray-500">{s.phone}</p>
                  </td>
                  <td className="p-3 max-w-50 truncate text-gray-600">{s.products}</td>
                  <td className="p-3 font-medium">{s.paymentTerms}</td>
                  <td className="p-3 text-right font-mono">
                    {settings.currency} {(s.totalPurchases || 0).toLocaleString()}
                  </td>
                  <td className="p-3 text-right font-mono font-bold text-brand-700">
                    {settings.currency} {(s.currentOutstandingBalance || 0).toLocaleString()}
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
                        onClick={() => {
                          setViewingSupplier(s);
                          setProfileTab('overview');
                        }}
                        title="View Statement & History"
                        className="p-1.5 rounded-lg bg-amber-50 text-amber-900 hover:bg-amber-100 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            title="Edit Supplier"
                            className="p-1.5 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(s)}
                            title={s.status === 'Active' ? 'Deactivate' : 'Activate'}
                            className="p-1.5 rounded-lg bg-red-50 text-brand-700 hover:bg-red-100 cursor-pointer"
                          >
                            {s.status === 'Active' ? (
                              <Ban className="w-3.5 h-3.5" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {currentUser?.role==='Admin'&&<button type="button" title="Delete supplier" aria-label={'Delete '+s.companyName} onClick={()=>void handleRemove(s)} className="p-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100"><Trash2 className="w-3.5 h-3.5"/></button>}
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

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white w-full max-w-2xl rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-base font-extrabold text-gray-900">
                {editingSupplier ? 'Edit Supplier' : 'Add New Supplier'}
              </h3>
              <button type="button" onClick={() => setIsModalOpen(false)}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Company / Farm Name *</label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Supplier Type *</label>
                <select
                  value={supplierType}
                  onChange={(e) => setSupplierType(e.target.value as SupplierType)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                >
                  {SUPPLIER_TYPES.map((t) => (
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
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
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
                <label className="font-bold text-gray-700 block mb-1">Phone Number *</label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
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
              <div className="sm:col-span-2">
                <label className="font-bold text-gray-700 block mb-1">Supplied Products *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Whole Chicken, White Eggs, Brown Eggs"
                  value={products}
                  onChange={(e) => setProducts(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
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
              {!editingSupplier && (
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Opening Balance</label>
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
                {editingSupplier ? 'Save Changes' : 'Create Supplier'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Supplier Profile & Account Statement Modal */}
      {viewingSupplier && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 bg-brand-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold">{viewingSupplier.companyName}</h3>
                <p className="text-xs text-gold-400">
                  {viewingSupplier.supplierType} • {viewingSupplier.phone} • Terms: {viewingSupplier.paymentTerms}
                </p>
              </div>
              <button type="button" onClick={() => setViewingSupplier(null)}>
                <X className="w-5 h-5 text-white/80" />
              </button>
            </div>

            <div className="px-6 pt-3 border-b border-gray-200 flex gap-2">
              {(['overview', 'purchases', 'payments', 'statement'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setProfileTab(tab)}
                  className={`px-3 py-2 text-xs font-bold border-b-2 capitalize cursor-pointer ${
                    profileTab === tab
                      ? 'border-brand-700 text-brand-700'
                      : 'border-transparent text-gray-500'
                  }`}
                >
                  {tab === 'statement' ? 'Account Statement' : tab}
                </button>
              ))}
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">
              {profileTab === 'overview' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-gray-50 border">
                    <p className="text-gray-500">Total Purchases</p>
                    <p className="text-base font-extrabold font-mono mt-1">
                      {settings.currency} {(viewingSupplier.totalPurchases || 0).toLocaleString()}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-green-50 border border-green-200">
                    <p className="text-green-700">Total Paid</p>
                    <p className="text-base font-extrabold font-mono text-green-800 mt-1">
                      {settings.currency} {(viewingSupplier.totalPayments || 0).toLocaleString()}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200">
                    <p className="text-red-700">Outstanding Payable</p>
                    <p className="text-base font-extrabold font-mono text-brand-700 mt-1">
                      {settings.currency} {(viewingSupplier.currentOutstandingBalance || 0).toLocaleString()}
                    </p>
                  </div>
                  <div className="sm:col-span-3 p-4 rounded-xl border space-y-1.5">
                    <p><strong>Owner:</strong> {viewingSupplier.owner}</p>
                    <p><strong>Address:</strong> {viewingSupplier.address}</p>
                    <p><strong>Products:</strong> {viewingSupplier.products}</p>
                    <p><strong>Notes:</strong> {viewingSupplier.notes || '-'}</p>
                  </div>
                </div>
              )}

              {profileTab === 'purchases' && (
                <table className="w-full text-left">
                  <thead className="bg-gray-50 font-bold text-[10px] uppercase">
                    <tr>
                      <th className="p-2">Invoice #</th>
                      <th className="p-2">Date</th>
                      <th className="p-2 text-right">Total</th>
                      <th className="p-2 text-right">Outstanding</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {supplierPurchases.map((p) => (
                      <tr key={p.id}>
                        <td className="p-2 font-mono font-bold">{p.purchaseInvoiceNumber}</td>
                        <td className="p-2">{p.purchaseDate}</td>
                        <td className="p-2 text-right font-mono">{settings.currency} {p.grandTotal.toLocaleString()}</td>
                        <td className="p-2 text-right font-mono text-brand-700">{settings.currency} {p.outstandingAmount.toLocaleString()}</td>
                        <td className="p-2">{p.purchaseStatus}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {profileTab === 'payments' && (
                <table className="w-full text-left">
                  <thead className="bg-gray-50 font-bold text-[10px] uppercase">
                    <tr>
                      <th className="p-2">Voucher #</th>
                      <th className="p-2">Date</th>
                      <th className="p-2">Method</th>
                      <th className="p-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {supplierPays.map((p) => (
                      <tr key={p.id}>
                        <td className="p-2 font-mono font-bold">{p.voucherNumber}</td>
                        <td className="p-2">{p.paymentDate}</td>
                        <td className="p-2">{p.paymentMethod}</td>
                        <td className="p-2 text-right font-mono font-bold text-green-700">
                          {settings.currency} {p.paymentAmount.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {profileTab === 'statement' && (
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="font-bold flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-brand-700" /> Supplier Ledger Statement
                    </span>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3 py-1.5 rounded-lg bg-brand-700 text-white font-bold flex items-center gap-1"
                    >
                      <Printer className="w-3.5 h-3.5" /> Print Statement
                    </button>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FFFBEB] border border-amber-200 flex justify-between font-bold">
                    <span>Net Payable Balance</span>
                    <span className="text-brand-700 font-mono">
                      {settings.currency} {(viewingSupplier.currentOutstandingBalance || 0).toLocaleString()}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
