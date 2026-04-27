'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Search, Plus, Edit2, Trash2, Package, Image, Loader2, Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import Modal from '@/components/Modal';
import DeleteConfirmModal from '@/components/DeleteConfirmModal';
import Pagination from '@/components/Pagination';
import LoadingSpinner from '@/components/LoadingSpinner';

const emptyProduct = {
  name: '',
  sku: '',
  barcode: '',
  category_id: '',
  brand_id: '',
  supplier_id: '',
  cost_price: '',
  selling_price: '',
  stock_quantity: '',
  low_stock_threshold: '10',
  unit: 'pc',
  size: '',
  color: '',
  description: '',
  image_url: '',
};

const ProductsPage = () => {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [stockFilter, setStockFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [form, setForm] = useState(emptyProduct);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errors, setErrors] = useState({});
  const [imagePreview, setImagePreview] = useState(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);
  const limit = 20;

  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      const params = { page: currentPage, limit };
      if (search) params.search = search;
      if (categoryFilter) params.category_id = categoryFilter;
      if (brandFilter) params.brand_id = brandFilter;
      if (stockFilter) params.stock_status = stockFilter;
      const res = await api.get('/products', { params });
      setProducts(res.data.data || res.data.products || res.data || []);
      setTotalPages(res.data.totalPages || res.data.total_pages || 1);
    } catch {
      toast.error('Failed to load products');
    } finally {
      setLoading(false);
    }
  }, [currentPage, search, categoryFilter, brandFilter, stockFilter]);

  const fetchFilters = async () => {
    try {
      const [catRes, brandRes, supRes] = await Promise.all([
        api.get('/categories'),
        api.get('/brands'),
        api.get('/suppliers'),
      ]);
      setCategories(catRes.data.data || catRes.data || []);
      setBrands(brandRes.data.data || brandRes.data || []);
      setSuppliers(supRes.data.data || supRes.data || []);
    } catch {
      // filters optional
    }
  };

  useEffect(() => {
    fetchFilters();
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, categoryFilter, brandFilter, stockFilter]);

  const openAddModal = () => {
    setSelectedProduct(null);
    setForm(emptyProduct);
    setErrors({});
    setImagePreview(null);
    setModalOpen(true);
  };

  const openEditModal = (product) => {
    setSelectedProduct(product);
    setForm({
      name: product.name || '',
      sku: product.sku || '',
      barcode: product.barcode || '',
      category_id: product.category_id || '',
      brand_id: product.brand_id || '',
      supplier_id: product.supplier_id || '',
      cost_price: product.cost_price ?? '',
      selling_price: product.selling_price ?? '',
      stock_quantity: product.stock_quantity ?? '',
      low_stock_threshold: product.low_stock_threshold ?? '10',
      unit: product.unit || 'pc',
      size: product.size || '',
      color: product.color || '',
      description: product.description || '',
      image_url: product.image_url || '',
    });
    setErrors({});
    setImagePreview(product.image_url || null);
    setModalOpen(true);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Client-side preview
    const reader = new FileReader();
    reader.onload = (ev) => setImagePreview(ev.target.result);
    reader.readAsDataURL(file);

    // Upload to server
    try {
      setUploading(true);
      const formData = new FormData();
      formData.append('image', file);
      const res = await api.post('/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      handleChange('image_url', res.data.url);
      toast.success('Image uploaded');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Image upload failed');
      setImagePreview(null);
    } finally {
      setUploading(false);
    }
  };

  const removeImage = () => {
    setImagePreview(null);
    handleChange('image_url', '');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Name is required';
    if (form.cost_price === '' || isNaN(form.cost_price)) e.cost_price = 'Valid cost price is required';
    if (form.selling_price === '' || isNaN(form.selling_price)) e.selling_price = 'Valid selling price is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    try {
      const payload = {
        ...form,
        cost_price: parseFloat(form.cost_price),
        selling_price: parseFloat(form.selling_price),
        stock_quantity: form.stock_quantity !== '' ? parseInt(form.stock_quantity) : 0,
        low_stock_threshold: form.low_stock_threshold !== '' ? parseInt(form.low_stock_threshold) : 10,
        category_id: form.category_id || null,
        brand_id: form.brand_id || null,
        supplier_id: form.supplier_id || null,
      };
      if (selectedProduct) {
        await api.put(`/products/${selectedProduct.id}`, payload);
        toast.success('Product updated successfully');
      } else {
        await api.post('/products', payload);
        toast.success('Product created successfully');
      }
      setModalOpen(false);
      fetchProducts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedProduct) return;
    setDeleting(true);
    try {
      await api.delete(`/products/${selectedProduct.id}`);
      toast.success('Product deleted successfully');
      setDeleteModalOpen(false);
      setSelectedProduct(null);
      fetchProducts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete product');
    } finally {
      setDeleting(false);
    }
  };

  const getStockBadge = (product) => {
    const qty = product.stock_quantity ?? 0;
    const threshold = product.low_stock_threshold ?? 10;
    if (qty <= 0) return <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-red-100 text-red-700">Out of Stock</span>;
    if (qty <= threshold) return <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-orange-100 text-orange-700">Low Stock</span>;
    return <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-green-100 text-green-700">In Stock</span>;
  };

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  return (
    <div className="space-y-6">
      {/* Top bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold text-gray-900">Products</h1>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search products..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input pl-9 w-64"
            />
          </div>
          <button onClick={openAddModal} className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
      </div>

      {/* Filter row */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="input w-auto min-w-[160px]"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select
          value={brandFilter}
          onChange={(e) => setBrandFilter(e.target.value)}
          className="input w-auto min-w-[140px]"
        >
          <option value="">All Brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        <select
          value={stockFilter}
          onChange={(e) => setStockFilter(e.target.value)}
          className="input w-auto min-w-[150px]"
        >
          <option value="">All Stock</option>
          <option value="in-stock">In Stock</option>
          <option value="low-stock">Low Stock</option>
          <option value="out-of-stock">Out of Stock</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        {loading ? (
          <LoadingSpinner text="Loading products..." />
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-400">
            <Package className="w-12 h-12 mb-3" />
            <p className="text-lg font-medium">No products found</p>
            <p className="text-sm">Try adjusting your search or filters</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="text-left px-4 py-3 font-medium text-gray-600 w-12"></th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Name</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">SKU</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Category</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Brand</th>
                  <th className="text-center px-4 py-3 font-medium text-gray-600">Size</th>
                  <th className="text-center px-4 py-3 font-medium text-gray-600">Color</th>
                  <th className="text-right px-4 py-3 font-medium text-gray-600">Cost</th>
                  <th className="text-right px-4 py-3 font-medium text-gray-600">Price</th>
                  <th className="text-center px-4 py-3 font-medium text-gray-600">Stock</th>
                  <th className="text-center px-4 py-3 font-medium text-gray-600">Status</th>
                  <th className="text-center px-4 py-3 font-medium text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {products.map((product) => (
                  <tr key={product.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center overflow-hidden">
                        {product.image_url ? (
                          <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                        ) : (
                          <Image className="w-5 h-5 text-gray-400" />
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900">{product.name}</td>
                    <td className="px-4 py-3 text-gray-500">{product.sku || '-'}</td>
                    <td className="px-4 py-3 text-gray-500">{product.category_name || product.category?.name || '-'}</td>
                    <td className="px-4 py-3 text-gray-500">{product.brand_name || product.brand?.name || '-'}</td>
                    <td className="px-4 py-3 text-center">
                      {product.size ? <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-blue-50 text-blue-700">{product.size}</span> : '-'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {product.color ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-700">
                          <span className="w-3 h-3 rounded-full border border-gray-300" style={{ backgroundColor: product.color.toLowerCase() }} />
                          {product.color}
                        </span>
                      ) : '-'}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-500">{parseFloat(product.cost_price || 0).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-medium text-gray-900">{parseFloat(product.selling_price || 0).toFixed(2)}</td>
                    <td className="px-4 py-3 text-center">{product.stock_quantity ?? 0}</td>
                    <td className="px-4 py-3 text-center">{getStockBadge(product)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => openEditModal(product)}
                          className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                          title="Edit"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => { setSelectedProduct(product); setDeleteModalOpen(true); }}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && products.length > 0 && (
          <div className="px-4 border-t border-gray-200">
            <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={selectedProduct ? 'Edit Product' : 'Add Product'} size="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
              <input className={`input ${errors.name ? 'border-red-400' : ''}`} value={form.name} onChange={(e) => handleChange('name', e.target.value)} placeholder="Product name" />
              {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">SKU</label>
              <input className="input" value={form.sku} onChange={(e) => handleChange('sku', e.target.value)} placeholder="SKU code" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Barcode</label>
              <input className="input" value={form.barcode} onChange={(e) => handleChange('barcode', e.target.value)} placeholder="Barcode" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <select className="input" value={form.category_id} onChange={(e) => handleChange('category_id', e.target.value)}>
                <option value="">Select category</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Brand</label>
              <select className="input" value={form.brand_id} onChange={(e) => handleChange('brand_id', e.target.value)}>
                <option value="">Select brand</option>
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Supplier</label>
              <select className="input" value={form.supplier_id} onChange={(e) => handleChange('supplier_id', e.target.value)}>
                <option value="">Select supplier</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name || s.company}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Size</label>
              <input className="input" value={form.size} onChange={(e) => handleChange('size', e.target.value)} placeholder="e.g. S, M, L, XL, 42, 10" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Color</label>
              <input className="input" value={form.color} onChange={(e) => handleChange('color', e.target.value)} placeholder="e.g. Red, Blue, Black" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Cost Price *</label>
              <input type="number" step="0.01" min="0" className={`input ${errors.cost_price ? 'border-red-400' : ''}`} value={form.cost_price} onChange={(e) => handleChange('cost_price', e.target.value)} placeholder="0.00" />
              {errors.cost_price && <p className="text-xs text-red-500 mt-1">{errors.cost_price}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Selling Price *</label>
              <input type="number" step="0.01" min="0" className={`input ${errors.selling_price ? 'border-red-400' : ''}`} value={form.selling_price} onChange={(e) => handleChange('selling_price', e.target.value)} placeholder="0.00" />
              {errors.selling_price && <p className="text-xs text-red-500 mt-1">{errors.selling_price}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Stock Quantity</label>
              <input type="number" min="0" className="input" value={form.stock_quantity} onChange={(e) => handleChange('stock_quantity', e.target.value)} placeholder="0" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Low Stock Threshold</label>
              <input type="number" min="0" className="input" value={form.low_stock_threshold} onChange={(e) => handleChange('low_stock_threshold', e.target.value)} placeholder="10" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Unit</label>
              <select className="input" value={form.unit} onChange={(e) => handleChange('unit', e.target.value)}>
                <option value="pc">Piece (pc)</option>
                <option value="kg">Kilogram (kg)</option>
                <option value="ltr">Liter (ltr)</option>
                <option value="box">Box</option>
                <option value="dozen">Dozen</option>
              </select>
            </div>
          </div>
          {/* Image Upload */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Product Image</label>
            <div className="flex items-start gap-4">
              <div className="relative w-28 h-28 rounded-xl border-2 border-dashed border-gray-300 flex items-center justify-center overflow-hidden bg-gray-50 shrink-0">
                {imagePreview ? (
                  <>
                    <img src={imagePreview} alt="Preview" className="w-full h-full object-cover rounded-xl" />
                    <button type="button" onClick={removeImage} className="absolute top-1 right-1 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600">
                      <X className="w-3 h-3" />
                    </button>
                  </>
                ) : (
                  <div className="text-center p-2">
                    <Image className="w-8 h-8 text-gray-300 mx-auto" />
                    <p className="text-[10px] text-gray-400 mt-1">No image</p>
                  </div>
                )}
                {uploading && (
                  <div className="absolute inset-0 bg-white/80 flex items-center justify-center rounded-xl">
                    <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                  </div>
                )}
              </div>
              <div className="flex-1">
                <input type="file" ref={fileInputRef} accept="image/*" onChange={handleImageUpload} className="hidden" />
                <button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploading} className="btn-secondary flex items-center gap-2 text-sm">
                  <Upload className="w-4 h-4" />
                  {uploading ? 'Uploading...' : 'Choose Image'}
                </button>
                <p className="text-xs text-gray-400 mt-2">JPG, PNG, GIF, WebP. Max 5MB.</p>
              </div>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea className="input min-h-[80px]" value={form.description} onChange={(e) => handleChange('description', e.target.value)} placeholder="Product description..." rows={3} />
          </div>
          <div className="flex items-center justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {selectedProduct ? 'Update Product' : 'Create Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <DeleteConfirmModal
        isOpen={deleteModalOpen}
        onClose={() => { setDeleteModalOpen(false); setSelectedProduct(null); }}
        onConfirm={handleDelete}
        title="Delete Product"
        message={`Are you sure you want to delete "${selectedProduct?.name}"? This action cannot be undone.`}
        loading={deleting}
      />
    </div>
  );
};

export default ProductsPage;
