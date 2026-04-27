'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import api from '@/lib/api';
import {
  Search, ShoppingCart, Plus, Minus, X, Trash2, User, CreditCard,
  Banknote, Smartphone, Loader2, CheckCircle, Printer, Package,
  Tag, Hash, RotateCcw, ChevronDown
} from 'lucide-react';

const POSPage = () => {
  // Product & category state
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [productsLoading, setProductsLoading] = useState(false);

  // Customer state
  const [customers, setCustomers] = useState([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);

  // Cart state
  const [cart, setCart] = useState([]);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [discountType, setDiscountType] = useState('fixed'); // 'fixed' or 'percentage'
  const [vatPercentage] = useState(5);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paidAmount, setPaidAmount] = useState('');
  const [notes, setNotes] = useState('');

  // UI state
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);
  const [receiptData, setReceiptData] = useState(null);
  const [showReceipt, setShowReceipt] = useState(false);

  const searchRef = useRef(null);
  const customerDropdownRef = useRef(null);

  // Fetch categories on mount
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const res = await api.get('/categories');
        setCategories(res.data?.data || res.data || []);
      } catch (err) {
        console.error('Failed to load categories:', err);
      }
    };
    fetchCategories();
  }, []);

  // Fetch products when search or category changes
  useEffect(() => {
    const fetchProducts = async () => {
      setProductsLoading(true);
      try {
        const params = { limit: 50 };
        if (searchQuery.trim()) params.search = searchQuery.trim();
        if (selectedCategory) params.category_id = selectedCategory;
        const res = await api.get('/products', { params });
        setProducts(res.data?.data || res.data || []);
      } catch (err) {
        console.error('Failed to load products:', err);
      } finally {
        setProductsLoading(false);
      }
    };

    const debounce = setTimeout(fetchProducts, 300);
    return () => clearTimeout(debounce);
  }, [searchQuery, selectedCategory]);

  // Fetch customers
  useEffect(() => {
    const fetchCustomers = async () => {
      try {
        const params = {};
        if (customerSearch.trim()) params.search = customerSearch.trim();
        const res = await api.get('/customers', { params });
        setCustomers(res.data?.data || res.data || []);
      } catch (err) {
        console.error('Failed to load customers:', err);
      }
    };

    const debounce = setTimeout(fetchCustomers, 300);
    return () => clearTimeout(debounce);
  }, [customerSearch]);

  // Close customer dropdown on outside click
  useEffect(() => {
    const handleClick = (e) => {
      if (customerDropdownRef.current && !customerDropdownRef.current.contains(e.target)) {
        setShowCustomerDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      // F2 - Focus search
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
      }
      // F9 - Complete sale
      if (e.key === 'F9') {
        e.preventDefault();
        handleCompleteSale();
      }
      // Escape - Clear cart
      if (e.key === 'Escape' && showReceipt) {
        setShowReceipt(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [cart, showReceipt]);

  // Cart operations
  const addToCart = useCallback((product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product_id === (product._id || product.id));
      if (existing) {
        return prev.map((item) =>
          item.product_id === (product._id || product.id)
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [
        ...prev,
        {
          product_id: product._id || product.id,
          name: product.name,
          unit_price: product.selling_price || product.price,
          quantity: 1,
          discount: 0,
          stock: product.stock_quantity || product.stock || product.quantity || 0,
          size: product.size || null,
          color: product.color || null,
        },
      ];
    });
  }, []);

  const updateQuantity = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product_id === productId
            ? { ...item, quantity: Math.max(0, item.quantity + delta) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((item) => item.product_id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setDiscountAmount(0);
    setDiscountType('fixed');
    setPaidAmount('');
    setNotes('');
    setSelectedCustomer(null);
    setCustomerSearch('');
  };

  // Calculations
  const subtotal = cart.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
  const discountValue =
    discountType === 'percentage' ? (subtotal * discountAmount) / 100 : Number(discountAmount) || 0;
  const afterDiscount = Math.max(0, subtotal - discountValue);
  const vatAmount = (afterDiscount * vatPercentage) / 100;
  const total = afterDiscount + vatAmount;
  const paid = Number(paidAmount) || 0;
  const due = Math.max(0, total - paid);
  const change = Math.max(0, paid - total);

  // Complete sale
  const handleCompleteSale = async () => {
    if (cart.length === 0) {
      setToast({ type: 'error', message: 'Cart is empty. Add products to continue.' });
      setTimeout(() => setToast(null), 3000);
      return;
    }

    if (paid <= 0 && paymentMethod === 'cash') {
      setToast({ type: 'error', message: 'Please enter the paid amount.' });
      setTimeout(() => setToast(null), 3000);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        customer_id: selectedCustomer?._id || selectedCustomer?.id || null,
        items: cart.map(({ product_id, quantity, unit_price, discount }) => ({
          product_id,
          quantity,
          unit_price,
          discount: discount || 0,
        })),
        discount_amount: discountValue,
        discount_type: discountType,
        vat_percentage: vatPercentage,
        payment_method: paymentMethod,
        paid_amount: paid,
        notes,
      };

      const res = await api.post('/sales', payload);
      const sale = res.data?.data || res.data;

      setReceiptData({
        ...sale,
        items: cart,
        customer: selectedCustomer,
        subtotal,
        discount: discountValue,
        vat: vatAmount,
        total,
        paid,
        change,
        paymentMethod,
      });

      setToast({
        type: 'success',
        message: `Sale completed! Invoice: ${sale?.invoice_number || sale?.invoiceNumber || 'N/A'}`,
      });
      setTimeout(() => setToast(null), 5000);

      setShowReceipt(true);
      clearCart();
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to complete sale. Please try again.';
      setToast({ type: 'error', message: msg });
      setTimeout(() => setToast(null), 4000);
    } finally {
      setSubmitting(false);
    }
  };

  // Print receipt
  const handlePrintReceipt = () => {
    window.print();
  };

  const paymentMethods = [
    { key: 'cash', label: 'Cash', icon: Banknote },
    { key: 'bank', label: 'Bank', icon: CreditCard },
    { key: 'bkash', label: 'bKash', icon: Smartphone },
  ];

  return (
    <div className="h-[calc(100vh-4rem)] flex gap-4 p-4 bg-gray-50 print:hidden">
      {/* Toast notification */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-white text-sm font-medium transition-all ${
            toast.type === 'success' ? 'bg-emerald-600' : 'bg-red-600'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle className="w-4 h-4" />
          ) : (
            <X className="w-4 h-4" />
          )}
          {toast.message}
          <button onClick={() => setToast(null)} className="ml-2 hover:opacity-80">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* LEFT SIDE - Products (60%) */}
      <div className="w-[60%] flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        {/* Search bar */}
        <div className="p-4 border-b border-gray-100">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-gray-400" />
            <input
              ref={searchRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, SKU, or barcode... (F2)"
              className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
            />
          </div>
        </div>

        {/* Category pills */}
        <div className="px-4 py-3 border-b border-gray-100 flex gap-2 overflow-x-auto scrollbar-thin">
          <button
            onClick={() => setSelectedCategory(null)}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
              !selectedCategory
                ? 'bg-indigo-600 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat._id || cat.id}
              onClick={() =>
                setSelectedCategory(
                  selectedCategory === (cat._id || cat.id) ? null : cat._id || cat.id
                )
              }
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                selectedCategory === (cat._id || cat.id)
                  ? 'bg-indigo-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Product grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {productsLoading ? (
            <div className="flex items-center justify-center h-40">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 text-gray-400">
              <Package className="w-10 h-10 mb-2" />
              <p className="text-sm">No products found</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 xl:grid-cols-4 gap-3">
              {products.map((product) => {
                const inCart = cart.find(
                  (item) => item.product_id === (product._id || product.id)
                );
                const stock = product.stock_quantity ?? product.stock ?? product.quantity ?? 0;
                const isOutOfStock = stock <= 0;

                return (
                  <button
                    key={product._id || product.id}
                    onClick={() => !isOutOfStock && addToCart(product)}
                    disabled={isOutOfStock}
                    className={`relative text-left p-3 rounded-xl border transition-all duration-150 ${
                      isOutOfStock
                        ? 'border-gray-200 bg-gray-50 opacity-60 cursor-not-allowed'
                        : inCart
                        ? 'border-indigo-300 bg-indigo-50 shadow-sm'
                        : 'border-gray-200 bg-white hover:border-indigo-200 hover:shadow-md hover:-translate-y-0.5'
                    }`}
                  >
                    {inCart && (
                      <span className="absolute -top-2 -right-2 w-5 h-5 bg-indigo-600 text-white text-xs rounded-full flex items-center justify-center font-bold z-10">
                        {inCart.quantity}
                      </span>
                    )}
                    {product.image_url && (
                      <div className="w-full h-20 -mx-3 -mt-3 mb-2 rounded-t-xl overflow-hidden bg-gray-100">
                        <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                      </div>
                    )}
                    <h3 className="text-sm font-semibold text-gray-800 truncate">
                      {product.name}
                    </h3>
                    {product.sku && (
                      <p className="text-[10px] text-gray-400 mt-0.5 flex items-center gap-1">
                        <Hash className="w-2.5 h-2.5" />
                        {product.sku}
                      </p>
                    )}
                    {(product.size || product.color) && (
                      <div className="flex items-center gap-1 mt-1 flex-wrap">
                        {product.size && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-blue-50 text-blue-600">{product.size}</span>
                        )}
                        {product.color && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                            <span className="w-2 h-2 rounded-full border" style={{ backgroundColor: product.color.toLowerCase() }} />
                            {product.color}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex items-end justify-between mt-2">
                      <span className="text-base font-bold text-indigo-600">
                        {(product.selling_price || product.price || 0).toFixed(2)}
                      </span>
                      <span
                        className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${
                          isOutOfStock
                            ? 'bg-red-100 text-red-600'
                            : stock <= 5
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {isOutOfStock ? 'Out' : `${stock} left`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Keyboard shortcuts hint */}
        <div className="px-4 py-2 border-t border-gray-100 flex gap-4 text-[10px] text-gray-400">
          <span><kbd className="px-1 py-0.5 bg-gray-100 rounded text-[10px]">F2</kbd> Search</span>
          <span><kbd className="px-1 py-0.5 bg-gray-100 rounded text-[10px]">F9</kbd> Complete Sale</span>
          <span><kbd className="px-1 py-0.5 bg-gray-100 rounded text-[10px]">Esc</kbd> Close Receipt</span>
        </div>
      </div>

      {/* RIGHT SIDE - Cart (40%) */}
      <div className="w-[40%] flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-4.5 h-4.5 text-indigo-600" />
            <h2 className="font-semibold text-gray-800">Cart</h2>
            {cart.length > 0 && (
              <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full font-medium">
                {cart.reduce((sum, item) => sum + item.quantity, 0)} items
              </span>
            )}
          </div>
          {cart.length > 0 && (
            <button
              onClick={clearCart}
              className="text-xs text-red-500 hover:text-red-700 flex items-center gap-1 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              Clear
            </button>
          )}
        </div>

        {/* Customer selector */}
        <div className="px-4 py-3 border-b border-gray-100" ref={customerDropdownRef}>
          <div className="relative">
            <User className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
            <input
              type="text"
              value={
                selectedCustomer
                  ? selectedCustomer.name
                  : customerSearch
              }
              onChange={(e) => {
                setCustomerSearch(e.target.value);
                setSelectedCustomer(null);
                setShowCustomerDropdown(true);
              }}
              onFocus={() => setShowCustomerDropdown(true)}
              placeholder="Search customer (optional)..."
              className="w-full pl-8 pr-8 py-2 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
            {selectedCustomer && (
              <button
                onClick={() => {
                  setSelectedCustomer(null);
                  setCustomerSearch('');
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {!selectedCustomer && (
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
            )}

            {showCustomerDropdown && !selectedCustomer && (
              <div className="absolute z-10 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-40 overflow-y-auto">
                <button
                  onClick={() => {
                    setSelectedCustomer(null);
                    setCustomerSearch('');
                    setShowCustomerDropdown(false);
                  }}
                  className="w-full px-3 py-2 text-left text-xs text-gray-500 hover:bg-gray-50"
                >
                  Walk-in Customer
                </button>
                {customers.map((c) => (
                  <button
                    key={c._id || c.id}
                    onClick={() => {
                      setSelectedCustomer(c);
                      setCustomerSearch('');
                      setShowCustomerDropdown(false);
                    }}
                    className="w-full px-3 py-2 text-left text-xs hover:bg-indigo-50 flex items-center justify-between"
                  >
                    <span className="font-medium text-gray-800">{c.name}</span>
                    {c.phone && <span className="text-gray-400">{c.phone}</span>}
                  </button>
                ))}
                {customers.length === 0 && (
                  <div className="px-3 py-2 text-xs text-gray-400 text-center">
                    No customers found
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Cart items */}
        <div className="flex-1 overflow-y-auto">
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-400 p-6">
              <ShoppingCart className="w-10 h-10 mb-2 opacity-40" />
              <p className="text-sm">Cart is empty</p>
              <p className="text-xs mt-1">Click products to add them</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {cart.map((item) => (
                <div
                  key={item.product_id}
                  className="px-4 py-2.5 flex items-center gap-3 hover:bg-gray-50/50 group"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">
                      {item.name}
                    </p>
                    {(item.size || item.color) && (
                      <div className="flex items-center gap-1 mt-0.5">
                        {item.size && <span className="text-[10px] px-1 py-0.5 rounded bg-blue-50 text-blue-600 font-medium">{item.size}</span>}
                        {item.color && <span className="text-[10px] px-1 py-0.5 rounded bg-gray-100 text-gray-600 font-medium">{item.color}</span>}
                      </div>
                    )}
                    <p className="text-xs text-gray-400">
                      {item.unit_price.toFixed(2)} x {item.quantity}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => updateQuantity(item.product_id, -1)}
                      className="w-6 h-6 rounded-md bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-colors"
                    >
                      <Minus className="w-3 h-3 text-gray-600" />
                    </button>
                    <span className="w-7 text-center text-xs font-semibold text-gray-700">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => updateQuantity(item.product_id, 1)}
                      className="w-6 h-6 rounded-md bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-colors"
                    >
                      <Plus className="w-3 h-3 text-gray-600" />
                    </button>
                  </div>

                  <span className="text-sm font-semibold text-gray-800 w-16 text-right">
                    {(item.unit_price * item.quantity).toFixed(2)}
                  </span>

                  <button
                    onClick={() => removeFromCart(item.product_id)}
                    className="w-6 h-6 rounded-md text-gray-300 hover:text-red-500 hover:bg-red-50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Cart summary and payment - always visible at bottom */}
        {cart.length > 0 && (
          <div className="border-t border-gray-200">
            {/* Summary */}
            <div className="px-4 py-3 space-y-2 text-sm">
              <div className="flex justify-between text-gray-500">
                <span>Subtotal</span>
                <span>{subtotal.toFixed(2)}</span>
              </div>

              {/* Discount row */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-gray-400" />
                  <span className="text-gray-500 text-sm">Discount</span>
                  <button
                    onClick={() =>
                      setDiscountType(discountType === 'fixed' ? 'percentage' : 'fixed')
                    }
                    className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-gray-500 font-medium transition-colors"
                  >
                    {discountType === 'fixed' ? 'Amt' : '%'}
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min="0"
                    value={discountAmount || ''}
                    onChange={(e) => setDiscountAmount(Number(e.target.value) || 0)}
                    className="w-16 px-2 py-1 border border-gray-200 rounded text-xs text-right focus:outline-none focus:border-indigo-400"
                    placeholder="0"
                  />
                  {discountValue > 0 && (
                    <span className="text-red-500 text-xs">-{discountValue.toFixed(2)}</span>
                  )}
                </div>
              </div>

              <div className="flex justify-between text-gray-500">
                <span>VAT ({vatPercentage}%)</span>
                <span>{vatAmount.toFixed(2)}</span>
              </div>

              <div className="flex justify-between font-bold text-gray-900 text-base pt-1 border-t border-gray-100">
                <span>Total</span>
                <span>{total.toFixed(2)}</span>
              </div>
            </div>

            {/* Payment method */}
            <div className="px-4 pb-3">
              <div className="flex rounded-lg bg-gray-100 p-0.5 mb-3">
                {paymentMethods.map(({ key, label, icon: Icon }) => (
                  <button
                    key={key}
                    onClick={() => setPaymentMethod(key)}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-medium transition-colors ${
                      paymentMethod === key
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>

              {/* Paid amount */}
              <div className="flex gap-2 mb-2">
                <div className="flex-1">
                  <label className="text-[10px] text-gray-400 font-medium uppercase tracking-wider mb-1 block">
                    Paid Amount
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    placeholder={total.toFixed(2)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div className="w-24">
                  <label className="text-[10px] text-gray-400 font-medium uppercase tracking-wider mb-1 block">
                    {due > 0 ? 'Due' : 'Change'}
                  </label>
                  <div
                    className={`px-3 py-2 rounded-lg text-sm font-semibold ${
                      due > 0
                        ? 'bg-red-50 text-red-600 border border-red-200'
                        : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                    }`}
                  >
                    {due > 0 ? due.toFixed(2) : change.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Notes */}
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Sale notes (optional)"
                className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs mb-3 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />

              {/* Action buttons */}
              <button
                onClick={handleCompleteSale}
                disabled={submitting || cart.length === 0}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold rounded-xl text-sm transition-colors flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4" />
                    Complete Sale (F9)
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Receipt Modal */}
      {showReceipt && receiptData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 print:bg-white print:static">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto print:shadow-none print:rounded-none print:max-w-none print:max-h-none print:mx-0">
            {/* Receipt content */}
            <div className="p-6 print:p-4" id="receipt-content">
              <div className="text-center mb-4">
                <h2 className="text-lg font-bold text-gray-900">EasyPOS</h2>
                <p className="text-xs text-gray-400">Point of Sale System</p>
                <div className="border-b border-dashed border-gray-300 my-3" />
                <p className="text-sm font-semibold">
                  Invoice #{receiptData.invoice_number || receiptData.invoiceNumber || 'N/A'}
                </p>
                <p className="text-xs text-gray-400">
                  {new Date().toLocaleString()}
                </p>
              </div>

              {receiptData.customer && (
                <div className="mb-3 text-xs">
                  <span className="text-gray-400">Customer: </span>
                  <span className="font-medium">{receiptData.customer.name}</span>
                </div>
              )}

              <div className="border-b border-dashed border-gray-300 mb-3" />

              {/* Items */}
              <div className="space-y-1.5 mb-3">
                {receiptData.items.map((item, i) => (
                  <div key={i} className="flex justify-between text-xs">
                    <div>
                      <span className="text-gray-700">{item.name}</span>
                      {(item.size || item.color) && (
                        <span className="text-gray-400 ml-1">({[item.size, item.color].filter(Boolean).join(', ')})</span>
                      )}
                      <span className="text-gray-400 ml-1">
                        x{item.quantity} @ {item.unit_price.toFixed(2)}
                      </span>
                    </div>
                    <span className="font-medium">
                      {(item.unit_price * item.quantity).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-b border-dashed border-gray-300 mb-3" />

              {/* Summary */}
              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-gray-500">
                  <span>Subtotal</span>
                  <span>{receiptData.subtotal.toFixed(2)}</span>
                </div>
                {receiptData.discount > 0 && (
                  <div className="flex justify-between text-gray-500">
                    <span>Discount</span>
                    <span>-{receiptData.discount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-gray-500">
                  <span>VAT (5%)</span>
                  <span>{receiptData.vat.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm text-gray-900 pt-1 border-t border-gray-200">
                  <span>Total</span>
                  <span>{receiptData.total.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-gray-500">
                  <span>Paid ({receiptData.paymentMethod})</span>
                  <span>{receiptData.paid.toFixed(2)}</span>
                </div>
                {receiptData.change > 0 && (
                  <div className="flex justify-between font-medium text-emerald-600">
                    <span>Change</span>
                    <span>{receiptData.change.toFixed(2)}</span>
                  </div>
                )}
              </div>

              <div className="border-b border-dashed border-gray-300 my-4" />
              <p className="text-center text-xs text-gray-400">Thank you for your purchase!</p>
            </div>

            {/* Modal actions (hidden when printing) */}
            <div className="px-6 pb-6 flex gap-2 print:hidden">
              <button
                onClick={handlePrintReceipt}
                className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <Printer className="w-4 h-4" />
                Print Receipt
              </button>
              <button
                onClick={() => setShowReceipt(false)}
                className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default POSPage;
