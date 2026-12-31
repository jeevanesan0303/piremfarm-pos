import React, { useEffect, useMemo, useState } from 'react';
import {
  Package, Search, Plus, Edit2, Trash2, Drumstick,
  X, Check, ChevronLeft, ChevronRight
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Product, SellingUnit } from '../../types';
import { ImageUploader } from '../common/ImageUploader';
import Swal from 'sweetalert2';
const SELLING_UNITS: SellingUnit[] = ['kg', 'g', 'Piece', 'Dozen', 'Tray', 'Pack'];
const BASE_UNITS: SellingUnit[] = ['kg', 'Piece', 'Pack'];
const unitLabel = (unit: SellingUnit): string => ({
  kg: 'Kilogram (kg)', g: 'Gram (g)', Piece: 'Piece',
  Dozen: 'Dozen', Tray: 'Tray', Pack: 'Pack',
}[unit]);

const validMoney = (n: number): boolean =>
  Number.isFinite(n) && n >= 0 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-7;

export const ProductsView: React.FC = () => {
  const { products, categories, addProduct, updateProduct, deleteProduct, settings } = useApp();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 10;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState<string>('');
  const [wholesalePrice, setWholesalePrice] = useState<string>('');
  const [purchasePrice, setPurchasePrice] = useState<number>(0);
  const [stock, setStock] = useState<number>(0);
  const [lowStockAlert, setLowStockAlert] = useState<number>(0);
  const [image, setImage] = useState('');
  const [barcode, setBarcode] = useState('');
  const [sku, setSku] = useState('');
  const [description, setDescription] = useState('');
  const [tax, setTax] = useState<number>(0);
  const [unit, setUnit] = useState<SellingUnit>('kg');

  const handleOpenAdd = () => {
    setEditingId(null);
    setName('');
    setCategory('');
    setPrice('');
    setWholesalePrice('');
    setPurchasePrice(0);
    setStock(0);
    setLowStockAlert(0);
    setImage('');
    setBarcode('');
    setSku('');
    setDescription('');
    setTax(0);
    setUnit('kg');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (p: Product) => {
    setEditingId(p.id);
    setName(p.name);
    setCategory(p.category || '');
    setPrice(String(p.price));
    setWholesalePrice(String(p.wholesalePrice ?? p.price));
    setPurchasePrice(p.purchasePrice);
    setStock(p.stock);
    setLowStockAlert(p.lowStockAlert);
    setImage(p.image);
    setBarcode(p.barcode);
    setSku(p.sku);
    setDescription(p.description || '');
    setTax(p.tax);
    setUnit(SELLING_UNITS.includes(p.unit) ? p.unit : (/egg/i.test(p.category) ? 'Piece' : 'kg'));
    setIsModalOpen(true);
  };


  const handleSave = async (e: React.FormEvent) => {
  e.preventDefault();

  if (!name.trim()) {
    await Swal.fire({
      icon: 'warning',
      title: 'Product name required',
      text: 'Please enter a product name.',
      confirmButtonColor: '#900910'
    });
    return;
  }

  if (!category || !categories.some(c => c.name === category)) {
    await Swal.fire({
      icon: 'warning',
      title: 'Category required',
      text: 'Please create or select a category.',
      confirmButtonColor: '#900910'
    });
    return;
  }

  const sellingPrice = Number(price);
  const wholesaleSellingPrice = Number(wholesalePrice);
  const existingProduct = products.find(p => p.id === editingId);

  if (
    price.trim() === '' ||
    !validMoney(sellingPrice) ||
    sellingPrice <= 0
  ) {
    await Swal.fire({
      icon: 'warning',
      title: 'Invalid selling price',
      text: 'Enter a positive retail price with up to two decimal places.',
      confirmButtonColor: '#900910'
    });
    return;
  }

  if (!wholesalePrice.trim() || !validMoney(wholesaleSellingPrice) || wholesaleSellingPrice <= 0 || !validMoney(purchasePrice)) {
    await Swal.fire({
      icon: 'warning', title: 'Invalid product prices',
      text: 'Enter a positive wholesale price and a non-negative purchase cost, with up to two decimal places.',
      confirmButtonColor: '#B91C1C',
    });
    return;
  }

  const validQuantity = (value: number) =>
    Number.isFinite(value) && value >= 0 &&
    ((unit === 'kg' || unit === 'g')
      ? Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-7
      : Number.isInteger(value));

  if (!validQuantity(stock) || !validQuantity(lowStockAlert)) {
    await Swal.fire({
      icon: 'warning', title: 'Invalid stock quantity',
      text: 'Enter non-negative stock quantities, using decimal weights for kg/g and whole numbers for counted units.',
      confirmButtonColor: '#B91C1C',
    });
    return;
  }

  try {
    const finalImageUrl = image;

    const productData: Omit<Product, 'id' | 'status'> = {
      name: name.trim(),
      category,
      price: sellingPrice,
      wholesalePrice: wholesaleSellingPrice,
      purchasePrice,
      stock,
      lowStockAlert,
      image: finalImageUrl,
      barcode,
      sku,
      description: description.trim(),
      tax,
      unit,
      isStockItem: existingProduct?.isStockItem ?? true,
    };

    if (editingId) {
      const { stock: _stock, unit: _unit, ...catalogChanges } = productData;
      await updateProduct(editingId, {
        ...catalogChanges,
        // Do not change the stock unit of existing stock or linked tray products.
        ...(!existingProduct || SELLING_UNITS.includes(existingProduct.unit) ? {} : { unit }),
      });
    } else {
      await addProduct({
        ...productData,
        status: "Active",
      });
    }

    setIsModalOpen(false);

    await Swal.fire({
      position: 'top',
      icon: 'success',
      iconColor: '#16a34a',
      title: editingId
        ? 'Product updated successfully!'
        : 'Product added successfully!',
      text: `${name.trim()} has been saved successfully.`,
      color: '#166534',
      background: '#ffffff',
      confirmButtonText: 'Done',
      confirmButtonColor: '#16a34a',
      timer: 2200,
      timerProgressBar: true,
      customClass: {
        popup: 'rounded-3xl',
        title: 'font-extrabold'
      }
    });
  } catch (error) {
    console.error("Product save failed:", error);

    await Swal.fire({
      icon: 'error',
      title: 'Unable to save product',
      text:
        error instanceof Error
          ? error.message
          : 'Unable to save product.',
      confirmButtonColor: '#dc2626'
    });
  }
};
const handleDeleteProduct = async (
  product: Product,
  event?: React.MouseEvent<HTMLButtonElement>
) => {
  event?.preventDefault();
  event?.stopPropagation();

  const confirmation = await Swal.fire({
    icon: 'warning',
    title: 'Delete product?',
    text: `Are you sure you want to delete "${product.name}"?`,
    showCancelButton: true,
    confirmButtonText: 'Yes, delete',
    cancelButtonText: 'Cancel',
    confirmButtonColor: '#dc2626',
    cancelButtonColor: '#6b7280',
    reverseButtons: true
  });

  if (!confirmation.isConfirmed) return;

  try {
    await deleteProduct(product.id);
    await Swal.fire({
      position: 'top',
      icon: 'success',
      iconColor: '#16a34a',
      title: 'Product deleted successfully!',
      text: `"${product.name}" was deleted.`,
      color: '#166534',
      background: '#ffffff',
      confirmButtonColor: '#16a34a',
      timer: 1800,
      timerProgressBar: true
    });
  } catch (error) {
    console.error('Unable to delete product:', error);
    await Swal.fire({
      icon: 'error',
      title: 'Unable to delete product',
      text:
        error instanceof Error
          ? error.message
          : 'Unable to delete product.',
      confirmButtonColor: '#dc2626'
    });
  }
};
  const filteredProducts = useMemo(() => products.filter(p => {

    const productCategory = p.category || '';
    const matchesCategory =
      categoryFilter === 'All' ||
      productCategory.toLowerCase() === categoryFilter.toLowerCase();
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase());
    const matchesDate = !dateFilter || p.createdAt === dateFilter;
    return matchesCategory && matchesSearch && matchesDate;
  }), [products, categoryFilter, search, dateFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));

  useEffect(() => {
    setCurrentPage(1);
  }, [categoryFilter, search, dateFilter]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, currentPage]);

  const startRow = filteredProducts.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endRow = Math.min(currentPage * PAGE_SIZE, filteredProducts.length);



  return (
    <div className="p-6 space-y-6 bg-[#FFFBEB] min-h-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">   
        <div>
          <h1 className="text-xl font-black text-gray-900 font-serif flex items-center gap-2">        
            <Package className="w-6 h-6 text-amber-600" /> Poultry &amp; Egg Products
          </h1>
          <p className="text-xs text-gray-500">Manage products, stock units, retail and wholesale prices</p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="px-4 py-2.5 bg-[#900910] hover:bg-[#70070C] text-white font-extrabold text-xs rounded-xl shadow-md hover:shadow-lg transition-all flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add Product
        </button>
      </div>

      {/* Main Table Container */}
      <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 w-full">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 focus:outline-none"
            >
              <option value="All">All Categories</option>
              {categories.map(c => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>

            {/* Calendar Date Filter */}
            <div className="flex items-center gap-1.5 shrink-0">
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 focus:outline-none cursor-pointer"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="px-2 py-1.5 text-red-500 hover:bg-red-50 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  title="Clear Date"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" /> 
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by name..."
              className="w-full pl-8 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gray-100 text-gray-400 font-bold uppercase text-[10px]"> 
                <th className="py-3 px-3">Product</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3">Retail Price</th>
                <th className="py-3 px-3">Wholesale Price</th>
                <th className="py-3 px-3">Stock</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 font-medium">
              {paginatedProducts.map((p) => {
                return (
                  <tr key={p.id} className="hover:bg-amber-50/30 transition-colors">
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 shrink-0 rounded-xl bg-[#F5EBDD] relative overflow-hidden flex items-center justify-center">
                          <Drumstick className="w-5 h-5 text-[#900910]" />
                          {p.image && (
                            <img
                              src={p.image}
                              alt={p.name}
                              className="absolute inset-0 w-full h-full object-cover"
                              onError={(event) => {
                                event.currentTarget.style.display = 'none';
                              }}
                            />
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-gray-900">{p.name}</p>
                          <p className="text-[10px] text-gray-400">{p.unit}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-semibold text-gray-700">
                      {p.category || 'Uncategorized'}
                    </td>
                    <td className="py-3 px-3 font-extrabold text-amber-700 font-mono">{settings.currency} {p.price.toFixed(2)}</td>
                    <td className="py-3 px-3 font-bold text-brand-700 font-mono">{settings.currency} {(p.wholesalePrice ?? p.price).toFixed(2)}</td>
                    <td className="py-3 px-3 font-mono">{p.linkedStockProductId ? "Shared stock" : p.stock + " " + p.unit}</td>
                    <td className="py-3 px-3">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(p)}
                          className="p-1.5 text-gray-500 hover:text-amber-600 rounded-lg hover:bg-gray-100"
                          title="Edit Product"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            void handleDeleteProduct(p, event);
                          }}
                          className="p-1.5 text-gray-500 hover:text-red-600 rounded-lg hover:bg-red-50"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredProducts.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] font-semibold text-gray-500">
              Showing <span className="font-black text-gray-800">{startRow}-{endRow}</span> of{' '}   
              <span className="font-black text-gray-800">{filteredProducts.length}</span> products · 10 per page
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage(page => Math.max(1, page - 1))}
                disabled={currentPage === 1}
                className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-[11px] font-bold text-gray-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>

              <span className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-black text-amber-800">
                Page {currentPage} / {totalPages}
              </span>

              <button
                type="button"
                onClick={() => setCurrentPage(page => Math.min(totalPages, page + 1))}
                disabled={currentPage === totalPages}
                className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-[11px] font-bold text-gray-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden border border-gray-100 p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="font-extrabold text-base text-gray-900 font-serif">
                {editingId ? 'Edit Product Item' : 'Add New Product Item'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="p-1 rounded-full hover:bg-gray-100 text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">      
              <ImageUploader
                value={image}
                onChange={setImage}
                label="Product Image (Browse, Drag & Drop)"
                aspectRatio="square"
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Product Name *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    placeholder="e.g. Whole Chicken or White Eggs"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Category *</label>      
                  <select
                    value={category}
                    required
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-800"
                  >
                    <option value="" disabled>
                      {categories.length ? "Select a category" : "Create a category first"}
                    </option>
                    {categories.map(c => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="product-base-unit" className="block text-xs font-bold text-gray-700 mb-1">Base Inventory Unit *</label>
                <select
                  id="product-base-unit"
                  value={unit}
                  onChange={(e) => {
                    const next = SELLING_UNITS.find(u => u === e.target.value);
                    if (next) {
                      setUnit(next);
                      if (!editingId) { setStock(0); setLowStockAlert(0); }
                    }
                  }}
                  disabled={Boolean(editingId && products.some(p => p.id === editingId && SELLING_UNITS.includes(p.unit)))}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold disabled:opacity-70"
                >
                  {(editingId ? SELLING_UNITS : BASE_UNITS).map(u => (
                    <option key={u} value={u}>{unitLabel(u)}</option>
                  ))}
                </select>
                <p className="text-[10px] text-gray-500 mt-1">Use kg for chicken and individual pieces for eggs. Existing valid stock units are locked to protect inventory.</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Retail Price ({settings.currency}/{unit}) *</label>
                  <input type="number" min="0.01" step="0.01" required value={price}
                    onChange={e => setPrice(e.target.value)} placeholder="e.g. 1250.00"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Wholesale Price ({settings.currency}/{unit}) *</label>
                  <input type="number" min="0.01" step="0.01" required value={wholesalePrice}
                    onChange={e => setWholesalePrice(e.target.value)} placeholder="e.g. 1150.00"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Purchase Cost ({settings.currency}/{unit})</label>
                  <input type="number" min="0" step="0.01" value={purchasePrice}
                    onChange={e => setPurchasePrice(Number(e.target.value))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">{editingId ? 'Current Stock' : 'Initial Stock'} ({unit})</label>
                  <input type="number" min="0" step={unit === 'kg' || unit === 'g' ? '0.001' : '1'} value={stock}
                    disabled={Boolean(editingId)} onChange={e => setStock(Number(e.target.value))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium disabled:opacity-70" />
                  {editingId && <p className="text-[10px] text-gray-500 mt-1">Adjust stock in Inventory.</p>}
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Low Stock Alert ({unit})</label>
                  <input type="number" min="0" step={unit === 'kg' || unit === 'g' ? '0.001' : '1'} value={lowStockAlert}
                    onChange={e => setLowStockAlert(Number(e.target.value))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Description</label>     
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  placeholder="e.g. Fresh skinless chicken, sold by weight"
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-gray-100 text-gray-700 font-bold rounded-xl text-xs hover:bg-gray-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#900910] text-white font-extrabold rounded-xl text-xs hover:bg-[#70070C] flex items-center gap-1 shadow-xs"
                >
                  <Check className="w-4 h-4" /> Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
