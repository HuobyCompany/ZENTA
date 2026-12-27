/**
 * Ormawa 2.0 - Market View (GoFood & Modern E-Commerce Style)
 * Halaman: Etalase, Detail Produk, Keranjang Belanja, Checkout, Pembayaran (Dual-Mode), Hasil Transaksi
 */
import { escapeHtml, waPhoneNumber } from '../core/utils.js';
import { showToast } from '../components/toast.js';
import { showConfirmModal } from '../components/confirm-modal.js';
import { auth } from '../core/auth-store.js';
import { renderQrisSvg, openMidtransSnapFallback } from '../core/midtrans-snap.js';
import { renderEmptyState } from '../components/empty-state.js';
import { navigateWithSharedElement, applyStagger } from '../core/motion.js';

// ─────────────────────────────────────────────
// STATE & STORAGE KERANJANG (Client-side localStorage)
// ─────────────────────────────────────────────
function getCartStorageKey(org) {
  const orgId = org?.id || org?.meta?.id || 'default';
  return `ormawa_cart_${orgId}`;
}

export function getCart(org) {
  try {
    const raw = localStorage.getItem(getCartStorageKey(org));
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

export function saveCart(org, cart) {
  try {
    localStorage.setItem(getCartStorageKey(org), JSON.stringify(cart));
  } catch (e) {}
}

export function addToCart(org, item) {
  const cart = getCart(org);
  const variantKey = (item.variant || '').trim();
  const existingIdx = cart.findIndex(i => Number(i.productId) === Number(item.productId) && ((i.variant || '').trim() === variantKey));
  
  if (existingIdx > -1) {
    const maxStock = item.maxStock || 999;
    cart[existingIdx].qty = Math.min(maxStock, cart[existingIdx].qty + (item.qty || 1));
  } else {
    cart.push({
      productId: Number(item.productId),
      name: item.name,
      category: item.category || '',
      price: Number(item.price) || 0,
      variant: variantKey,
      qty: Math.max(1, item.qty || 1),
      image: item.image || '',
      maxStock: item.maxStock || 999
    });
  }
  saveCart(org, cart);
  return cart;
}

export function updateCartQty(org, productId, variant, delta) {
  let cart = getCart(org);
  const variantKey = (variant || '').trim();
  const idx = cart.findIndex(i => Number(i.productId) === Number(productId) && ((i.variant || '').trim() === variantKey));
  
  if (idx > -1) {
    cart[idx].qty += delta;
    if (cart[idx].qty <= 0) {
      cart.splice(idx, 1);
    } else if (cart[idx].maxStock && cart[idx].qty > cart[idx].maxStock) {
      cart[idx].qty = cart[idx].maxStock;
    }
    saveCart(org, cart);
  }
  return cart;
}

export function removeFromCart(org, productId, variant) {
  let cart = getCart(org);
  const variantKey = (variant || '').trim();
  cart = cart.filter(i => !(Number(i.productId) === Number(productId) && ((i.variant || '').trim() === variantKey)));
  saveCart(org, cart);
  return cart;
}

export function clearCart(org) {
  try {
    localStorage.removeItem(getCartStorageKey(org));
  } catch (e) {}
}

export function getCartTotals(org) {
  const cart = getCart(org);
  const totalCount = cart.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  const totalPrice = cart.reduce((sum, item) => sum + ((Number(item.price) || 0) * (Number(item.qty) || 0)), 0);
  return { totalCount, totalPrice, items: cart };
}

// ─────────────────────────────────────────────
// STATE PEMBELIAN LANGSUNG ("Beli Sekarang" / Direct Buy)
// Dipisahkan dari Keranjang Belanja agar tidak mencemari cart bila batal/kembali
// ─────────────────────────────────────────────
const DIRECT_CHECKOUT_SESSION_KEY = 'ormawa_direct_checkout';

export function getDirectCheckoutItem(org) {
  try {
    const orgId = org?.id || 'default';
    const raw = sessionStorage.getItem(`${DIRECT_CHECKOUT_SESSION_KEY}_${orgId}`);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

export function setDirectCheckoutItem(org, item) {
  try {
    const orgId = org?.id || 'default';
    if (item) {
      sessionStorage.setItem(`${DIRECT_CHECKOUT_SESSION_KEY}_${orgId}`, JSON.stringify(item));
    } else {
      sessionStorage.removeItem(`${DIRECT_CHECKOUT_SESSION_KEY}_${orgId}`);
    }
  } catch (e) {}
}

export function clearDirectCheckoutItem(org) {
  setDirectCheckoutItem(org, null);
}

// ─────────────────────────────────────────────
// STATE PESANAN AKTIF (Session / Memory)
// ─────────────────────────────────────────────
const ORDER_SESSION_KEY = 'ormawa_active_order';

function getActiveOrderSession() {
  try {
    const raw = sessionStorage.getItem(ORDER_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function setActiveOrderSession(orderData) {
  try {
    if (orderData) {
      sessionStorage.setItem(ORDER_SESSION_KEY, JSON.stringify(orderData));
    } else {
      sessionStorage.removeItem(ORDER_SESSION_KEY);
    }
  } catch (e) {}
}

function clearActiveOrderSession() {
  setActiveOrderSession(null);
  _currentOrder = {
    orderId: null,
    orderCode: null,
    total: 0,
    mode: 'manual_whatsapp',
    gatewayEnabled: false,
    whatsappUrl: '',
    manualQrisImage: '',
    bankInfo: '',
    items: [],
    name: '',
    phone: '',
    address: '',
    notes: '',
    qris: null,
    isPaid: false,
    receiptNo: null
  };
}

let _currentOrder = getActiveOrderSession() || {
  orderId: null,
  orderCode: null,
  total: 0,
  mode: 'manual_whatsapp',
  gatewayEnabled: false,
  whatsappUrl: '',
  manualQrisImage: '',
  bankInfo: '',
  items: [],
  name: '',
  phone: '',
  address: '',
  notes: '',
  qris: null,
  isPaid: false,
  receiptNo: null
};

// State detail produk saat dibuka
let _detailState = { product: null, variant: null, qty: 1 };

// ─────────────────────────────────────────────
// HELPER FORMAT & TAMPILAN
// ─────────────────────────────────────────────
function fmtPrice(n) {
  return 'Rp\u00a0' + Number(n || 0).toLocaleString('id-ID');
}

function renderStars(rating) {
  const full = Math.floor(rating || 0);
  const half = (rating || 0) - full >= 0.5;
  let s = '';
  for (let i = 0; i < full; i++) s += '<i data-lucide="star" class="text-amber-400 text-xs"></i>';
  if (half) s += '<i data-lucide="star-half" class="text-amber-400 text-xs"></i>';
  return s;
}

function renderProductPlaceholder(product, size = 'md') {
  const icons = { 'Apparel': 'bi-bag', 'Merchandise': 'bi-gift', 'Aksesoris': 'bi-gem', 'Stationery': 'bi-journal-text', 'Pakaian': 'bi-bag' };
  const cat = product?.category || 'Merchandise';
  const icon = icons[cat] || 'bi-box';
  const colors = { 'Apparel': 'bg-blue-50 text-blue-400', 'Merchandise': 'bg-rose-50 text-rose-400', 'Aksesoris': 'bg-amber-50 text-amber-400', 'Stationery': 'bg-emerald-50 text-emerald-400', 'Pakaian': 'bg-blue-50 text-blue-400' };
  const cls = colors[cat] || 'bg-slate-50 text-slate-400';
  const iconSize = size === 'lg' ? 'text-5xl' : size === 'sm' ? 'text-2xl' : 'text-3xl';
  const fallbackHtml = `<div class="w-full h-full ${cls} flex items-center justify-center"><i class="bi ${icon} ${iconSize}"></i></div>`;

  if (product && product.image) {
    return `
      <img src="${escapeHtml(product.image)}" alt="" class="w-full h-full object-cover"
        onerror="this.style.display='none'; if (this.nextElementSibling) this.nextElementSibling.style.display='flex';" />
      <div class="w-full h-full ${cls} items-center justify-center hidden">
        <i class="bi ${icon} ${iconSize}"></i>
      </div>
    `;
  }
  return fallbackHtml;
}

// ─────────────────────────────────────────────
// 1. ETALASE (MARKET LIST)
// ─────────────────────────────────────────────
export function renderMarketView(org) {
  const products = org.products || [];
  const { totalCount, totalPrice } = getCartTotals(org);

  if (!products.length) {
    return `
      <div class="p-6 text-center">
        <div class="bg-white rounded-[20px] p-8 border border-[#E6E9F2]">
          <p class="font-bold text-slate-700">Katalog Belum Tersedia</p>
          <p class="text-sm text-slate-500 mt-1">Produk merchandise akan segera hadir.</p>
        </div>
      </div>
    `;
  }

  const top5 = [...products].sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0)).slice(0, 5);
  const newest = products.filter(p => p.isNew).slice(0, 6);

  return `
    <div class="flex flex-col w-full min-w-0 pb-6" id="market-view-root">

      <!-- SEARCH BAR STICKY DENGAN TOMBOL LACAK & KERANJANG -->
      <div class="sticky top-14 z-30 bg-white/95 backdrop-blur-md px-4 lg:px-7 py-2.5 border-b border-slate-200/80">
        <div class="flex items-center gap-2 lg:max-w-2xl">
          <div class="relative flex-1">
            <div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <i data-lucide="search" class="w-4 h-4"></i>
            </div>
            <input type="text" id="market-search-input" placeholder="Cari merchandise ormawa..."
              class="w-full h-10 pl-10 pr-9 rounded-xl bg-slate-100/80 border border-slate-200/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-xs sm:text-sm text-slate-800 placeholder-slate-400 transition">
            <button type="button" id="btn-market-search-clear"
              class="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 hidden" aria-label="Bersihkan">
              <i data-lucide="x-circle" class="w-4 h-4"></i>
            </button>
          </div>
          <a href="#/order-status"
            class="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-700 hover:text-primary hover:border-primary active:scale-95 transition shrink-0"
            aria-label="Lacak Pesanan" title="Lacak Pesanan">
            <i data-lucide="package-search" class="w-4 h-4"></i>
          </a>
          <a href="#/market/keranjang"
            class="relative w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-700 hover:text-primary hover:border-primary active:scale-95 transition shrink-0"
            aria-label="Lihat Keranjang">
            <i data-lucide="shopping-cart" class="w-4 h-4"></i>
            ${totalCount > 0 ? `
              <span class="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-white text-[10px] font-black flex items-center justify-center shadow-xs ring-2 ring-white animate-in zoom-in-50">
                ${totalCount > 99 ? '99+' : totalCount}
              </span>
            ` : ''}
          </a>
        </div>
      </div>

      <!-- TOP 5 TERLARIS -->
      <div class="px-5 lg:px-7 pt-5 lg:pt-6">
        <div class="flex items-center justify-between mb-3">
          <div class="flex items-center gap-2">
            <div class="w-7 h-7 rounded-lg bg-amber-100 flex items-center justify-center">
              <i data-lucide="trophy" class="text-amber-500 text-sm"></i>
            </div>
            <h2 class="text-[16px] font-bold text-slate-900">Top 5 Terlaris</h2>
          </div>
        </div>
        <div class="flex gap-3 overflow-x-auto no-scrollbar pb-2 lg:grid lg:grid-cols-5 lg:gap-4 lg:overflow-visible lg:pb-0" style="scrollbar-width:none">
          ${top5.map((prod, idx) => `
            <a href="#/market/${prod.id}" data-id="${prod.id}"
              class="product-link shrink-0 w-36 lg:w-full bg-white rounded-[16px] border border-[#E6E9F2] overflow-hidden active:scale-95 transition shadow-xs cursor-pointer block">
              <div class="w-full h-24 relative overflow-hidden bg-slate-50">
                ${renderProductPlaceholder(prod, 'sm')}
                <div class="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-amber-500 text-white text-[12px] font-black flex items-center justify-center shadow-sm">${idx + 1}</div>
                ${prod.status === 'Pre-Order' ? '<span class="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-primary text-primary-contrast text-[11px] font-bold">PO</span>' : ''}
              </div>
              <div class="p-2.5">
                <p class="text-[12px] font-bold text-slate-900 line-clamp-2 leading-tight">${escapeHtml(prod.name)}</p>
                <p class="text-[13px] font-extrabold text-primary mt-1">${fmtPrice(prod.price)}</p>
                <p class="text-[11px] text-slate-400 mt-0.5">${(prod.soldCount || 0).toLocaleString('id-ID')} terjual</p>
              </div>
            </a>
          `).join('')}
        </div>
      </div>

      <!-- PRODUK TERBARU -->
      ${newest.length > 0 ? `
        <div class="px-5 lg:px-7 pt-5 lg:pt-6">
          <div class="flex items-center justify-between mb-3">
            <div class="flex items-center gap-2">
              <div class="w-7 h-7 rounded-lg bg-emerald-100 flex items-center justify-center">
                <i data-lucide="sparkles" class="text-emerald-500 text-sm"></i>
              </div>
              <h2 class="text-[16px] font-bold text-slate-900">Produk Terbaru</h2>
            </div>
          </div>
          <div class="flex gap-3 overflow-x-auto no-scrollbar pb-2 lg:grid lg:grid-cols-5 lg:gap-4 lg:overflow-visible lg:pb-0" style="scrollbar-width:none">
            ${newest.map(prod => `
              <a href="#/market/${prod.id}" data-id="${prod.id}"
                class="product-link shrink-0 w-36 lg:w-full bg-white rounded-[16px] border border-[#E6E9F2] overflow-hidden active:scale-95 transition shadow-xs cursor-pointer block">
                <div class="w-full h-24 relative overflow-hidden bg-slate-50">
                  ${renderProductPlaceholder(prod, 'sm')}
                  <span class="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[11px] font-bold">BARU</span>
                </div>
                <div class="p-2.5">
                  <p class="text-[12px] font-bold text-slate-900 line-clamp-2 leading-tight">${escapeHtml(prod.name)}</p>
                  <p class="text-[13px] font-extrabold text-primary mt-1">${fmtPrice(prod.price)}</p>
                </div>
              </a>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <!-- SEMUA PRODUK (GRID) -->
      <div class="px-5 lg:px-7 pt-5 lg:pt-6 pb-8">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-[16px] font-bold text-slate-900">Semua Produk</h2>
          <span class="text-[12px] text-slate-400 font-medium" id="market-count-label">${products.length} produk</span>
        </div>
        <div class="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3 lg:gap-4" id="market-grid">
          ${renderProductGrid(products)}
        </div>
        <div id="market-empty" class="hidden py-10 text-center flex flex-col items-center gap-2">
          <i data-lucide="search" class="text-3xl text-slate-300"></i>
          <p class="text-slate-500 text-sm font-medium">Produk tidak ditemukan</p>
        </div>
      </div>

      <!-- FLOATING CART BAR (Jika keranjang ada isinya) -->
      ${totalCount > 0 ? `
        <div class="fixed bottom-[74px] left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[400px] lg:bottom-6 lg:left-auto lg:right-8 lg:translate-x-0 lg:w-auto lg:min-w-[340px] lg:max-w-[420px] z-30 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <a href="#/market/keranjang"
            class="flex items-center justify-between px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-xl shadow-slate-900/20 active:scale-[0.98] transition">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-emerald-400 font-black">
                <i data-lucide="shopping-cart" class="text-lg"></i>
              </div>
              <div>
                <p class="text-[12px] font-medium text-slate-300">${totalCount} Barang di Keranjang</p>
                <p class="text-[14px] font-black text-amber-300">${fmtPrice(totalPrice)}</p>
              </div>
            </div>
            <div class="flex items-center gap-1.5 text-xs font-bold bg-white/20 hover:bg-white/30 px-3 py-1.5 rounded-xl text-white transition">
              <span>Buka</span>
              <i data-lucide="chevron-right" class="text-xs"></i>
            </div>
          </a>
        </div>
      ` : ''}

    </div>
  `;
}

function renderProductGrid(products) {
  return products.map(prod => `
    <a href="#/market/${prod.id}"
      class="product-link bg-white rounded-[16px] border border-[#E6E9F2] overflow-hidden active:scale-[0.97] transition shadow-xs flex flex-col cursor-pointer"
      data-product-card data-id="${prod.id}" data-category="${escapeHtml(prod.category || '')}" data-name="${escapeHtml((prod.name || '').toLowerCase())}">
      <div class="w-full aspect-square relative overflow-hidden bg-slate-50" data-shared-cover="product-cover-${prod.id}">
        ${renderProductPlaceholder(prod, 'md')}
        ${prod.status === 'Pre-Order' ? '<span class="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-primary text-primary-contrast text-[11px] font-bold shadow-xs">Pre-Order</span>' : '<span class="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[11px] font-bold shadow-xs">Ready</span>'}
        ${prod.isNew ? '<span class="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-rose-500 text-white text-[11px] font-bold shadow-xs">Baru</span>' : ''}
      </div>
      <div class="p-3 flex flex-col flex-1 justify-between">
        <h3 class="font-bold text-slate-900 text-[13px] line-clamp-2 leading-tight" data-shared-title="product-title-${prod.id}">${escapeHtml(prod.name)}</h3>
        <div class="mt-2 pt-1 border-t border-slate-50 flex items-center justify-between">
          <span class="text-[14px] font-extrabold text-primary">${fmtPrice(prod.price)}</span>
          <span class="text-[11px] text-slate-400">${(prod.soldCount || 0).toLocaleString('id-ID')} terjual</span>
        </div>
      </div>
    </a>
  `).join('');
}

// ─────────────────────────────────────────────
// 2. DETAIL PRODUK
// ─────────────────────────────────────────────
function getProductVariants(product) {
  if (Array.isArray(product?.variants) && product.variants.length > 0) {
    return { label: 'Varian', options: product.variants };
  }
  if (product?.variations) {
    let vars = product.variations;
    if (typeof vars === 'string') {
      try { vars = JSON.parse(vars); } catch (e) { vars = null; }
    }
    if (vars && typeof vars === 'object' && !Array.isArray(vars)) {
      const keys = Object.keys(vars);
      if (keys.length > 0) {
        const firstKey = keys[0];
        const val = vars[firstKey];
        if (Array.isArray(val) && val.length > 0) {
          return { label: firstKey, options: val };
        }
      }
    } else if (Array.isArray(vars) && vars.length > 0) {
      return { label: 'Varian', options: vars };
    }
  }
  return { label: 'Varian', options: [] };
}

export function renderProductDetailView(org, productId) {
  const products = org.products || [];
  const product = products.find(p => String(p.id) === String(productId) || p.slug === productId) || products[0];
  if (!product) {
    return `<div class="p-6 text-center"><a href="#/market" class="text-primary font-bold">← Kembali ke Etalase</a></div>`;
  }

  const shortName = org.meta?.shortName || org.meta?.name || 'Ormawa';
  _detailState.product = product;
  _detailState.variant = '';
  _detailState.qty = 1;

  const adminWa = org.treasury?.whatsapp_admin || org.whatsapp || '6281234567890';
  const cleanWa = waPhoneNumber(adminWa);
  const waAskUrl = `https://wa.me/${cleanWa}?text=` + encodeURIComponent(`Halo Pengurus ${shortName}, saya ingin menanyakan ketersediaan dan detail untuk produk: *${product.name}*`);

  const relatedProducts = products.filter(p => String(p.id) !== String(product.id)).slice(0, 4);

  return `
    <div class="flex flex-col w-full min-w-0 bg-white pb-20 lg:bg-transparent lg:pb-10" id="product-detail-root">
      <div class="flex flex-col lg:grid lg:grid-cols-12 lg:gap-7 lg:px-7 lg:pt-6 lg:items-start">

        <!-- FOTO PRODUK DENGAN HERO CARD -->
        <div data-shared-id="product-cover-${product.id}" class="w-full aspect-square bg-slate-50 relative overflow-hidden lg:col-span-5 lg:rounded-[24px] lg:border lg:border-[#E6E9F2] lg:shadow-xs lg:sticky lg:top-20">
          ${renderProductPlaceholder(product, 'lg')}
        </div>

        <!-- KOLOM KANAN: INFO, AKSI & DESKRIPSI -->
        <div class="flex flex-col lg:col-span-7 lg:bg-white lg:rounded-[24px] lg:border lg:border-[#E6E9F2] lg:p-6 lg:shadow-xs">

          <!-- INFO HARGA & JUDUL PRODUK -->
          <div class="px-5 lg:px-0 pt-5 lg:pt-0 pb-2 flex flex-col gap-1">
            <h1 data-shared-id="product-title-${product.id}" class="text-[20px] lg:text-[24px] font-extrabold text-slate-900 leading-snug tracking-tight">${escapeHtml(product.name)}</h1>
            <div class="flex items-center gap-3 mt-1.5">
              <span class="text-[24px] lg:text-[28px] font-black text-primary">${fmtPrice(product.price)}</span>
              <span class="text-[12px] text-slate-400 font-medium">${(product.soldCount || 0).toLocaleString('id-ID')} terjual</span>
            </div>
          </div>

          <div class="h-px bg-[#E6E9F2] mx-5 lg:mx-0 my-3"></div>

          <!-- JUMLAH PEMBELIAN -->
          <div class="px-5 lg:px-0 pb-3 flex items-center justify-between">
            <span class="text-[13px] font-bold text-slate-700">Jumlah Pesanan</span>
            <div class="flex items-center gap-3">
              <button type="button" id="btn-qty-minus"
                class="w-9 h-9 rounded-full border border-[#E6E9F2] flex items-center justify-center text-slate-600 hover:border-primary hover:text-primary active:scale-90 transition">
                <i data-lucide="minus" class="text-lg"></i>
              </button>
              <span class="text-[16px] font-bold text-slate-900 min-w-[24px] text-center" id="qty-display">1</span>
              <button type="button" id="btn-qty-plus"
                class="w-9 h-9 rounded-full bg-primary text-primary-contrast flex items-center justify-center active:scale-90 transition">
                <i data-lucide="plus" class="text-lg"></i>
              </button>
            </div>
          </div>

          <!-- TOMBOL AKSI: STICKY BAWAH DI HP, INLINE DI PC -->
          <div class="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] bg-white border-t border-[#E6E9F2] px-4 py-3 flex gap-3 z-40 shadow-lg items-center lg:static lg:z-auto lg:translate-x-0 lg:max-w-none lg:border-0 lg:shadow-none lg:px-0 lg:py-2"
               style="padding-bottom: max(12px, env(safe-area-inset-bottom, 12px));">
            <!-- Tambah ke Keranjang -->
            <button type="button" id="btn-add-to-cart"
              class="flex-1 h-12 rounded-xl border-2 border-primary text-primary hover:bg-primary/5 font-bold text-[14px] flex items-center justify-center gap-2 active:scale-95 transition">
              <i data-lucide="shopping-cart" class="text-lg"></i>
              <span>Tambah ke Keranjang</span>
            </button>

            <!-- Beli Sekarang -->
            <button type="button" id="btn-buy-now"
              class="flex-1 h-12 rounded-xl bg-primary text-primary-contrast font-bold text-[14px] flex items-center justify-center gap-2 active:scale-95 transition shadow-sm">
              <i data-lucide="shopping-cart" class="text-lg"></i>
              <span>Beli Sekarang</span>
            </button>
          </div>

          <div class="h-px bg-[#E6E9F2] mx-5 lg:mx-0 mb-3 lg:mt-3"></div>

          <!-- DESKRIPSI LENGKAP -->
          <div class="px-5 lg:px-0 pb-4">
            <h2 class="text-[14px] font-bold text-slate-900 mb-2">Deskripsi Produk</h2>
            <p class="text-[14px] text-slate-600 leading-relaxed whitespace-pre-line">${escapeHtml(product.description || 'Merchandise resmi berlisensi organisasi. Nyaman digunakan untuk aktivitas perkuliahan maupun kegiatan kepanitiaan.')}</p>
          </div>

          <!-- INFORMASI DETAIL & SPESIFIKASI -->
          <div class="px-5 lg:px-0 pb-4">
            <h2 class="text-[14px] font-bold text-slate-900 mb-2.5">Spesifikasi & Informasi</h2>
            <div class="bg-slate-50 rounded-[18px] border border-[#E6E9F2] p-4 flex flex-col gap-2.5 text-[13px]">
              <div class="flex items-center justify-between">
                <span class="text-slate-500">Kondisi</span>
                <span class="font-bold text-slate-800">100% Baru (Official Merchandise)</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-slate-500">Status Stok</span>
                <span class="font-bold ${(product.stock || 0) > 0 ? 'text-emerald-600' : 'text-amber-600'}">
                  ${(product.stock || 0) > 0 ? `${product.stock} pcs Ready Stock` : 'Pre-Order / Dipesan Khusus'}
                </span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-slate-500">Pengambilan</span>
                <span class="font-bold text-slate-800">${escapeHtml(org?.labels?.secretariat_label || 'Ruang Sekretariat')} / Dikirim</span>
              </div>
            </div>
          </div>

          <!-- JAMINAN PRODUK RESMI -->
          <div class="px-5 lg:px-0 pb-5 lg:pb-0">
            <div class="bg-blue-50/80 rounded-[16px] border border-blue-100 p-3.5 flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-blue-100 text-primary flex items-center justify-center shrink-0">
                <i data-lucide="badge-check" class="text-xl"></i>
              </div>
              <div class="flex-1 min-w-0">
                <h4 class="text-[13px] font-bold text-slate-900 leading-snug">Official Merchandise ${escapeHtml(shortName)}</h4>
                <p class="text-[11px] text-slate-500 leading-tight mt-0.5">Penjualan mendukung kegiatan dan program kerja organisasi.</p>
              </div>
            </div>
          </div>

        </div>
      </div>

      <!-- PRODUK TERKAIT LAINNYA -->
      ${relatedProducts.length > 0 ? `
        <div class="px-5 lg:px-7 pb-6 lg:mt-8">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-[15px] font-bold text-slate-900">Merchandise Lainnya</h2>
            <a href="#/market" class="text-[12px] font-semibold text-primary hover:underline">Lihat Semua</a>
          </div>
          <div class="flex gap-3 overflow-x-auto no-scrollbar pb-2 lg:grid lg:grid-cols-4 lg:gap-4 lg:overflow-visible lg:pb-0" style="scrollbar-width:none">
            ${relatedProducts.map(rel => `
              <a href="#/market/${rel.id}" data-id="${rel.id}"
                class="product-link shrink-0 w-36 lg:w-full bg-white rounded-[16px] border border-[#E6E9F2] overflow-hidden active:scale-95 transition shadow-xs block cursor-pointer">
                <div class="w-full h-24 lg:h-36 relative overflow-hidden bg-slate-50">
                  ${renderProductPlaceholder(rel, 'sm')}
                </div>
                <div class="p-2.5 lg:p-3">
                  <p class="text-[12px] lg:text-[13px] font-bold text-slate-900 line-clamp-1 leading-tight">${escapeHtml(rel.name)}</p>
                  <p class="text-[13px] lg:text-[14px] font-extrabold text-primary mt-1">${fmtPrice(rel.price)}</p>
                </div>
              </a>
            `).join('')}
          </div>
        </div>
      ` : ''}

    </div>
  `;
}

// ─────────────────────────────────────────────
// 3. KERANJANG BELANJA (CART)
// ─────────────────────────────────────────────
export function renderCartView(org) {
  const { totalCount, totalPrice, items } = getCartTotals(org);

  if (!items.length) {
    return `
      <div class="flex flex-col w-full min-w-0 min-h-[70vh] items-center justify-center px-5 py-12" id="cart-view-root">
        <div class="w-full max-w-sm flex flex-col items-center text-center">
          <div class="w-20 h-20 rounded-3xl bg-slate-100 flex items-center justify-center mb-4 text-slate-400">
            <i data-lucide="shopping-cart" class="text-4xl"></i>
          </div>
          <h2 class="text-[18px] font-extrabold text-slate-800">Keranjang Belanja Kosong</h2>
          <p class="text-[13px] text-slate-500 mt-1.5 leading-relaxed max-w-xs">
            Belum ada merchandise yang kamu tambahkan. Yuk jelajahi katalog merchandise ormawa!
          </p>
          <a href="#/market"
            class="mt-6 px-6 h-11 rounded-xl bg-primary text-primary-contrast font-bold text-[14px] inline-flex items-center gap-2 active:scale-95 transition shadow-sm">
            <i data-lucide="store"></i>
            <span>Mulai Belanja</span>
          </a>
        </div>
      </div>
    `;
  }

  return `
    <div class="flex flex-col w-full min-w-0 pb-32 lg:pb-10 lg:px-7 lg:pt-6" id="cart-view-root">
      <div class="flex flex-col lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
        <div class="lg:col-span-7 flex flex-col">

      <!-- HEADER INFO -->
      <div class="px-5 lg:px-0 pt-4 lg:pt-0 pb-2 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <h1 class="text-[16px] font-extrabold text-slate-900">Daftar Barang</h1>
          <span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">${totalCount} item</span>
        </div>
        <button type="button" id="btn-clear-cart" class="text-[12px] font-semibold text-rose-500 hover:text-rose-600 active:scale-95 transition">
          Hapus Semua
        </button>
      </div>

      <!-- LIST ITEM KERANJANG -->
      <div class="px-5 lg:px-0 flex flex-col gap-3 mt-2" id="cart-items-container">
        ${items.map((item, idx) => `
          <div class="bg-white rounded-[18px] border border-[#E6E9F2] p-3.5 flex gap-3 items-center relative shadow-xs"
            data-cart-item data-id="${item.productId}" data-variant="${escapeHtml(item.variant || '')}">
            <div class="w-16 h-16 rounded-xl overflow-hidden shrink-0 bg-slate-50">
              ${renderProductPlaceholder(item, 'sm')}
            </div>
            <div class="flex-1 min-w-0">
              <h3 class="text-[13px] font-bold text-slate-900 line-clamp-1 leading-snug">${escapeHtml(item.name)}</h3>
              ${item.variant ? `<p class="text-[11px] font-medium text-slate-500 mt-0.5"><span class="bg-slate-100 px-1.5 py-0.5 rounded-md">Varian: ${escapeHtml(item.variant)}</span></p>` : ''}
              <p class="text-[13px] font-extrabold text-primary mt-1">${fmtPrice(item.price)}</p>
            </div>
            
            <!-- STEPPER QTY & REMOVE -->
            <div class="flex flex-col items-end gap-2 shrink-0">
              <button type="button" class="btn-remove-item text-slate-300 hover:text-rose-500 text-sm transition p-1"
                data-id="${item.productId}" data-variant="${escapeHtml(item.variant || '')}" title="Hapus produk">
                <i data-lucide="trash-2"></i>
              </button>
              <div class="flex items-center gap-2 bg-slate-50 border border-[#E6E9F2] rounded-lg p-0.5">
                <button type="button" class="btn-cart-minus w-6 h-6 rounded-md bg-white border border-[#E6E9F2] flex items-center justify-center text-slate-700 active:scale-90 text-xs font-bold transition"
                  data-id="${item.productId}" data-variant="${escapeHtml(item.variant || '')}">
                  <i data-lucide="minus"></i>
                </button>
                <span class="text-[13px] font-bold text-slate-900 min-w-[20px] text-center">${item.qty}</span>
                <button type="button" class="btn-cart-plus w-6 h-6 rounded-md bg-primary text-white flex items-center justify-center active:scale-90 text-xs font-bold transition"
                  data-id="${item.productId}" data-variant="${escapeHtml(item.variant || '')}">
                  <i data-lucide="plus"></i>
                </button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>

        </div>

        <div class="lg:col-span-5 lg:sticky lg:top-20 flex flex-col gap-4">
      <!-- RINGKASAN BIAYA -->
      <div class="px-5 lg:px-0 mt-5 lg:mt-0">
        <h2 class="text-[14px] font-bold text-slate-900 mb-2.5">Ringkasan Pesanan</h2>
        <div class="bg-white rounded-[18px] border border-[#E6E9F2] p-4 flex flex-col gap-2.5 text-[13px]">
          <div class="flex items-center justify-between text-slate-600">
            <span>Total Kuantitas</span>
            <span class="font-bold text-slate-800">${totalCount} pcs</span>
          </div>
          <div class="flex items-center justify-between text-slate-600">
            <span>Subtotal Produk</span>
            <span class="font-bold text-slate-800">${fmtPrice(totalPrice)}</span>
          </div>
          <div class="flex items-center justify-between text-slate-600">
            <span>Biaya Layanan</span>
            <span class="font-bold text-emerald-600">Gratis</span>
          </div>
          <div class="h-px bg-[#E6E9F2] my-1"></div>
          <div class="flex items-center justify-between text-[14px]">
            <span class="font-bold text-slate-900">Total Tagihan</span>
            <span class="font-black text-primary text-[16px]">${fmtPrice(totalPrice)}</span>
          </div>
        </div>
      </div>

      <!-- STICKY FOOTER CHECKOUT -->
      <div class="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] bg-white border-t border-[#E6E9F2] px-5 py-3.5 z-30 shadow-lg lg:static lg:z-auto lg:translate-x-0 lg:max-w-none lg:rounded-[18px] lg:border lg:shadow-xs">
        <div class="flex items-center justify-between mb-2">
          <div class="flex flex-col">
            <span class="text-[11px] text-slate-400 font-medium">Total Pembayaran</span>
            <span class="text-[18px] font-black text-primary">${fmtPrice(totalPrice)}</span>
          </div>
          <span class="text-[12px] text-slate-500 font-medium">${totalCount} barang</span>
        </div>
        <a href="#/market/checkout"
          class="w-full h-12 rounded-xl bg-primary text-primary-contrast font-bold text-[15px] flex items-center justify-center gap-2 active:scale-95 transition shadow-sm">
          <i data-lucide="lock" class="text-base"></i>
          <span>Lanjut ke Checkout</span>
          <i data-lucide="arrow-right" class="text-base"></i>
        </a>
      </div>

        </div>
      </div>
    </div>
  `;
}

// ─────────────────────────────────────────────
// 4. CHECKOUT
// ─────────────────────────────────────────────
export function renderCheckoutView(org, productId) {
  const isDirectBuy = Boolean(productId);
  let cartItems = [];

  if (isDirectBuy) {
    // 1. Jalur Beli Sekarang (Direct Checkout): ambil khusus produk yang dipilih saat ini
    const directItem = getDirectCheckoutItem(org);
    if (directItem && String(directItem.productId) === String(productId)) {
      cartItems = [directItem];
    } else {
      const prod = (org.products || []).find(p => String(p.id) === String(productId) || p.slug === productId);
      if (prod) {
        cartItems = [{
          productId: prod.id,
          name: prod.name,
          category: prod.category || '',
          price: Number(prod.price) || 0,
          variant: prod.variants?.[0] || '',
          qty: 1,
          image: prod.image || '',
          maxStock: prod.stock || 99
        }];
      }
    }
  } else {
    // 2. Jalur Keranjang (Cart Checkout): ambil dari keranjang belanja
    clearDirectCheckoutItem(org);
    cartItems = getCart(org);
  }

  if (!cartItems.length) {
    return `
      <div class="p-6 text-center my-10">
        <div class="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400">
          <i data-lucide="shopping-cart" class="text-3xl"></i>
        </div>
        <p class="font-bold text-slate-800 text-base">Tidak ada barang untuk di-checkout</p>
        <p class="text-xs text-slate-500 mt-1">Silakan pilih produk terlebih dahulu.</p>
        <a href="#/market" class="mt-4 inline-block px-5 py-2.5 bg-primary text-primary-contrast font-bold text-xs rounded-xl shadow-xs">
          ← Kembali ke Etalase
        </a>
      </div>
    `;
  }

  const totalPrice = cartItems.reduce((sum, item) => sum + (item.price * item.qty), 0);
  const totalCount = cartItems.reduce((sum, item) => sum + item.qty, 0);

  // Bersihkan sesi pesanan lama agar pesanan yang sudah dibatalkan/selesai tidak terbawa lagi ke checkout baru
  clearActiveOrderSession();

  // Pre-fill HANYA dari profil anggota yang sedang login (bukan dari pesanan lama)
  const member = auth.getMember();
  const prefillName = member?.name || '';
  const prefillPhone = member?.phone || member?.whatsapp || '';
  const prefillAddress = member?.address || '';

  const isGateway = !!org.treasury?.payment_gateway_enabled;

  return `
    <div class="flex flex-col w-full min-w-0 pb-32 lg:pb-10 lg:px-7 lg:pt-6" id="checkout-view-root">
      <div class="flex flex-col lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
        <div class="lg:col-span-7 flex flex-col">

      <!-- RINGKASAN BARANG -->
      <div class="px-5 lg:px-0 pt-4 lg:pt-0 pb-2">
        <div class="flex items-center justify-between mb-2.5">
          <h2 class="text-[15px] font-bold text-slate-900">Barang yang Dipesan</h2>
          ${isDirectBuy 
            ? `<a href="#/market/${productId}" class="text-[12px] font-semibold text-primary hover:underline">Ubah Pesanan</a>` 
            : `<a href="#/market/keranjang" class="text-[12px] font-semibold text-primary hover:underline">Ubah Keranjang</a>`}
        </div>
        <div class="bg-white rounded-[18px] border border-[#E6E9F2] p-3.5 flex flex-col gap-3">
          ${cartItems.map((item, i) => `
            <div class="flex items-center gap-3 ${i > 0 ? 'pt-3 border-t border-slate-100' : ''}">
              <div class="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-50">
                ${renderProductPlaceholder(item, 'sm')}
              </div>
              <div class="flex-1 min-w-0">
                <p class="text-[13px] font-bold text-slate-900 line-clamp-1 leading-snug">${escapeHtml(item.name)}</p>
                ${item.variant ? `<p class="text-[11px] text-slate-500">Varian: ${escapeHtml(item.variant)}</p>` : ''}
                <div class="flex items-center justify-between mt-1 text-[12px]">
                  <span class="text-slate-500">${item.qty}x ${fmtPrice(item.price)}</span>
                  <span class="font-extrabold text-slate-800">${fmtPrice(item.price * item.qty)}</span>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- DATA PENERIMA & ALAMAT -->
      <div class="px-5 lg:px-0 pt-2 pb-2">
        <h2 class="text-[15px] font-bold text-slate-900 mb-2.5">Data Pengiriman</h2>
        <div class="bg-white rounded-[18px] border border-[#E6E9F2] p-4 flex flex-col gap-3.5">
          <div>
            <label class="text-[12px] font-bold text-slate-700 mb-1.5 block">Nama Penerima <span class="text-rose-500">*</span></label>
            <input type="text" id="checkout-name" placeholder="Nama lengkap penerima" value="${escapeHtml(prefillName)}"
              class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-[14px] text-slate-800 transition">
          </div>
          <div>
            <label class="text-[12px] font-bold text-slate-700 mb-1.5 block">Nomor WhatsApp Aktif <span class="text-rose-500">*</span></label>
            <input type="tel" id="checkout-phone" placeholder="08xxxxxxxxxx" value="${escapeHtml(prefillPhone)}"
              class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-[14px] text-slate-800 transition">
            <span class="text-[11px] text-slate-400 mt-1 block">Nomor ini digunakan untuk konfirmasi & bukti pengiriman.</span>
          </div>
          <div>
            <label class="text-[12px] font-bold text-slate-700 mb-1.5 block">Alamat / Lokasi Pengambilan <span class="text-rose-500">*</span></label>
            <textarea id="checkout-address" placeholder="Contoh: ${org?.labels?.education_level === 'school' ? 'Ruang OSIS / Kelas X RPL 1' : 'Gedung PKM Lantai 2 / Ruang Ormawa'}, atau alamat lengkap pengiriman..." rows="3"
              class="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E9F2] bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-[14px] text-slate-800 transition resize-none">${escapeHtml(prefillAddress)}</textarea>
          </div>
          <div>
            <label class="text-[12px] font-bold text-slate-700 mb-1.5 block">Catatan Tambahan (Opsional)</label>
            <input type="text" id="checkout-notes" placeholder="Misal: Titip di pos satpam / warna cadangan..."
              class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-[14px] text-slate-800 transition">
          </div>
        </div>
      </div>

        </div>

        <div class="lg:col-span-5 lg:sticky lg:top-20 flex flex-col gap-4">
      <!-- INFORMASI & SOP METODE PEMBAYARAN -->
      <div class="px-5 lg:px-0 pt-2 lg:pt-0 pb-4 lg:pb-0 flex flex-col gap-3">
        <h2 class="text-[15px] font-bold text-slate-900">Metode Pembayaran</h2>

        <div class="bg-white rounded-[18px] border border-[#E6E9F2] p-4 flex items-start gap-3.5 shadow-2xs">
          <div class="w-10 h-10 rounded-xl ${
            (org.treasury?.payment_mode === 'gateway' || org.treasury?.payment_gateway_enabled)
              ? 'bg-blue-50 text-blue-600'
              : (org.treasury?.payment_mode === 'wa_business' ? 'bg-purple-50 text-purple-600' : 'bg-emerald-50 text-emerald-600')
          } flex items-center justify-center shrink-0">
            <i class="bi ${
              (org.treasury?.payment_mode === 'gateway' || org.treasury?.payment_gateway_enabled)
                ? 'bi-shield-check text-xl'
                : (org.treasury?.payment_mode === 'wa_business' ? 'bi-robot text-xl' : 'bi-whatsapp text-xl')
            }"></i>
          </div>
          <div class="flex-1">
            <div class="flex items-center gap-2">
              <span class="text-[13px] font-bold text-slate-900">
                ${
                  (org.treasury?.payment_mode === 'gateway' || org.treasury?.payment_gateway_enabled)
                    ? 'QRIS Instan (Semua E-Wallet & Mobile Banking)'
                    : (org.treasury?.payment_mode === 'wa_business' ? 'Transfer & Konfirmasi WhatsApp API' : 'Transfer & WhatsApp Manual')
                }
              </span>
              <span class="text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                (org.treasury?.payment_mode === 'gateway' || org.treasury?.payment_gateway_enabled)
                  ? 'bg-emerald-100 text-emerald-700'
                  : (org.treasury?.payment_mode === 'wa_business' ? 'bg-purple-100 text-purple-700' : 'bg-emerald-100 text-emerald-700')
              }">
                ${(org.treasury?.payment_mode === 'gateway' || org.treasury?.payment_gateway_enabled) ? 'QRIS' : 'Resmi'}
              </span>
            </div>
            <p class="text-[12px] text-slate-500 mt-1 leading-relaxed">
              ${
                (org.treasury?.payment_mode === 'gateway' || org.treasury?.payment_gateway_enabled)
                  ? 'Scan QRIS langsung di halaman berikutnya menggunakan aplikasi pembayaran apa saja (GoPay, OVO, DANA, ShopeePay, LinkAja, atau M-Banking).'
                  : (org.treasury?.payment_mode === 'wa_business'
                    ? 'Transfer ke rekening resmi atau QRIS, lalu unggah bukti. WhatsApp Business kami akan mengirimkan konfirmasi & kwitansi 20 digit secara otomatis.'
                    : 'Transfer ke rekening resmi / QRIS dan hubungi pengurus via WhatsApp. Kwitansi resmi akan diterbitkan setelah verifikasi.')
              }
            </p>
          </div>
        </div>

        <!-- ACCORDION PANDUAN SOP PEMBAYARAN BAGI PEMBELI -->
        <details class="group bg-slate-50 rounded-[18px] border border-[#E6E9F2] p-3.5 text-xs transition">
          <summary class="flex items-center justify-between font-bold text-slate-800 cursor-pointer list-none select-none">
            <span class="flex items-center gap-2 text-primary">
              <i data-lucide="help-circle"></i>
              <span>Bagaimana alur pembayaran pesanan ini?</span>
            </span>
            <i data-lucide="chevron-down" class="text-slate-400 group-open:rotate-180 transition-transform"></i>
          </summary>
          <div class="mt-3 pt-3 border-t border-slate-200/70 text-slate-600 space-y-2 leading-relaxed">
            <p><strong>1. Buat Pesanan:</strong> Tekan tombol di bawah untuk membuat pesanan dan mendapatkan kode pesanan unik.</p>
            <p><strong>2. Selesaikan Pembayaran:</strong> Bayar sesuai nominal total (bebas biaya layanan/admin).</p>
            <p><strong>3. Penerbitan Kwitansi:</strong> Anda akan mendapatkan Kwitansi Resmi 20 digit murni yang dapat diunduh dalam format PDF.</p>
            <p><strong>4. Tracking Pesanan:</strong> Pembeli (termasuk yang tidak login) dapat melacak status barang kapan saja di menu Lacak Pesanan.</p>
          </div>
        </details>

        <!-- TRUST BADGES -->
        <div class="grid grid-cols-2 gap-2 text-[11px] text-slate-500 pt-1">
          <div class="flex items-center gap-1.5">
            <i data-lucide="shield-alert" class="text-emerald-600 text-sm"></i>
            <span>Tercatat Resmi di Buku Kas</span>
          </div>
          <div class="flex items-center gap-1.5">
            <i data-lucide="receipt" class="text-primary text-sm"></i>
            <span>Kwitansi 20 Digit Valid</span>
          </div>
        </div>
      </div>

      <!-- STICKY FOOTER CHECKOUT -->
      <div class="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] bg-white border-t border-[#E6E9F2] px-5 py-3.5 z-30 shadow-lg lg:static lg:z-auto lg:translate-x-0 lg:max-w-none lg:rounded-[18px] lg:border lg:shadow-xs">
        <div class="flex items-center justify-between mb-2">
          <span class="text-[13px] text-slate-500 font-medium">Total Pembayaran (${totalCount} item)</span>
          <span class="text-[18px] font-black text-primary">${fmtPrice(totalPrice)}</span>
        </div>
        <button type="button" id="btn-confirm-checkout"
          class="w-full h-12 rounded-xl bg-primary text-primary-contrast font-bold text-[15px] flex items-center justify-center gap-2 active:scale-95 transition shadow-sm">
          <i data-lucide="lock" class="text-base"></i>
          <span>Buat Pesanan & Bayar</span>
        </button>
      </div>

        </div>
      </div>
    </div>
  `;
}

// ─────────────────────────────────────────────
// 5. PEMBAYARAN (3-MODE: GATEWAY, WA BUSINESS, WA BIASA)
// ─────────────────────────────────────────────
export function renderPaymentView(org, productId) {
  const order = _currentOrder;
  const pMode = order.mode || org.treasury?.payment_mode || (org.treasury?.payment_gateway_enabled ? 'gateway' : 'wa_biasa');
  const isGateway = pMode === 'gateway' || order.gatewayEnabled;
  const isWaBiz = pMode === 'wa_business';
  const total = order.total || 0;
  const orderCode = order.orderCode || ('ORD-' + Date.now().toString().slice(-8));
  const shortName = org.meta?.shortName || org.meta?.name || 'Ormawa';

  const qrisImage = order.manualQrisImage || org.treasury?.manual_qris_image || '';
  const bankInfo = order.bankInfo || org.treasury?.bank_info || '';

  return `
    <div class="flex flex-col w-full min-w-0 pb-40 lg:pb-10 lg:max-w-3xl lg:mx-auto lg:pt-6" id="payment-view-root">

      <!-- CARD STATUS & RINGKASAN TAGIHAN -->
      <div class="px-5 pt-4">
        <div class="bg-gradient-to-br from-slate-900 to-slate-800 rounded-[20px] p-5 text-white shadow-md relative overflow-hidden">
          <div class="absolute -right-6 -bottom-6 w-32 h-32 rounded-full bg-white/5 pointer-events-none"></div>
          
          <div class="flex items-center justify-between mb-3">
            <div class="flex items-center gap-2">
              <span class="text-[12px] text-slate-300 font-medium">Kode Pesanan:</span>
              <span class="text-[12px] font-mono font-bold text-amber-300 tracking-wider bg-white/10 px-2 py-0.5 rounded-md" id="copy-order-code">
                ${escapeHtml(orderCode)}
              </span>
            </div>
            <button type="button" id="btn-copy-code" class="text-xs text-slate-300 hover:text-white flex items-center gap-1 active:scale-90 transition" title="Salin kode">
              <i data-lucide="clipboard"></i>
            </button>
          </div>

          <div class="flex flex-col mt-2">
            <span class="text-[12px] text-slate-400 font-medium">Total yang Harus Dibayar</span>
            <div class="flex items-center justify-between mt-0.5">
              <span class="text-[24px] font-black text-white tracking-tight" id="payment-total-display">${fmtPrice(total)}</span>
              <button type="button" id="btn-copy-total" class="px-2.5 py-1 rounded-lg bg-white/15 text-white text-[11px] font-bold hover:bg-white/25 active:scale-90 transition">
                Salin Nominal
              </button>
            </div>
          </div>

          <div class="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[11px]">
            <span class="text-slate-400">Status Pembayaran:</span>
            <span class="px-2 py-0.5 rounded-full ${
              isGateway ? 'bg-blue-500/20 text-blue-300' : (isWaBiz ? 'bg-purple-500/20 text-purple-300' : 'bg-amber-500/20 text-amber-300')
            } font-bold uppercase tracking-wider">
              ${isGateway ? 'Menunggu Gateway' : (isWaBiz ? 'Menunggu Transfer WA API' : 'Menunggu Transfer')}
            </span>
          </div>
        </div>
      </div>

      <!-- KONTEN INTI BERDASARKAN 3 MODE -->
      ${isGateway ? `
        <!-- MODE A: QRIS KUSTOM ORMAWA 2.0 (TANPA TEMPLATE MIDTRANS & TANPA BANK) -->
        <div class="px-5 pt-4 flex flex-col gap-3">
          <div class="bg-white rounded-[22px] border border-[#E6E9F2] p-5 shadow-xs flex flex-col items-center text-center gap-3">
            <div class="flex items-center justify-between w-full pb-2.5 border-b border-slate-100">
              <div class="flex items-center gap-2">
                <span class="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-black uppercase tracking-wider">QRIS Resmi</span>
                <span class="text-xs font-bold text-slate-700">${escapeHtml(shortName)}</span>
              </div>
              <span id="qris-countdown" class="text-[11px] font-mono font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                Menunggu Scan
              </span>
            </div>

            <div id="qris-image-wrapper" class="p-3 bg-white rounded-2xl border-2 border-slate-100 shadow-sm w-[230px] h-[230px] flex items-center justify-center">
              ${order.qris?.qr_url ? `
                <img src="${escapeHtml(order.qris.qr_url)}" alt="QRIS Pembayaran ${escapeHtml(orderCode)}" class="w-full h-full object-contain rounded-xl">
              ` : `
                <div class="flex flex-col items-center gap-2 text-slate-400">
                  <i data-lucide="loader-2" class="w-7 h-7 animate-spin text-primary"></i>
                  <span class="text-[11px] font-semibold">Menyiapkan QRIS...</span>
                </div>
              `}
            </div>

            <div class="flex flex-col gap-1">
              <p class="text-[13px] font-extrabold text-slate-900">Scan QRIS untuk Membayar ${fmtPrice(total)}</p>
            </div>

            <div id="qris-error-box" class="hidden w-full p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold"></div>
          </div>
        </div>
      ` : (isWaBiz ? `
        <!-- MODE B: WHATSAPP BUSINESS API (OTOMATIS) -->
        <div class="px-5 pt-4 flex flex-col gap-3.5">
          <!-- INFO REKENING & QRIS -->
          ${qrisImage ? `
            <div class="bg-white rounded-[18px] border border-[#E6E9F2] p-4 flex flex-col items-center text-center">
              <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Kode QRIS Pembayaran Resmi</span>
              <p class="text-[14px] font-extrabold text-slate-900 mt-0.5">Scan QRIS ${escapeHtml(shortName)}</p>
              
              <div class="mt-3 p-3 bg-white rounded-2xl border-2 border-slate-100 shadow-sm max-w-[220px]">
                <img src="${escapeHtml(qrisImage)}" alt="QRIS Pembayaran" class="w-full aspect-square object-contain rounded-xl">
              </div>

              <a href="${escapeHtml(qrisImage)}" target="_blank" download="QRIS-${escapeHtml(shortName)}.png"
                class="mt-3 text-[12px] font-bold text-primary hover:underline flex items-center gap-1.5">
                <i data-lucide="download"></i>
                <span>Simpan Gambar QRIS</span>
              </a>
            </div>
          ` : ''}

          ${bankInfo ? `
            <div class="bg-white rounded-[18px] border border-[#E6E9F2] p-4 flex flex-col gap-2">
              <div class="flex items-center gap-2 text-slate-800 font-bold text-[13px]">
                <i data-lucide="landmark" class="text-primary"></i>
                <span>Rekening Resmi Organisasi</span>
              </div>
              <div class="bg-slate-50 rounded-xl p-3 border border-[#E6E9F2] text-[13px] text-slate-700 font-mono whitespace-pre-wrap leading-relaxed select-all" id="bank-info-box">
                ${escapeHtml(bankInfo)}
              </div>
            </div>
          ` : ''}

          <!-- 2-STEP AUTOMATED GUIDE -->
          <div class="bg-purple-50/60 rounded-[18px] border border-purple-200/70 p-4 flex flex-col gap-2.5">
            <div class="flex items-center gap-2 text-purple-900 font-bold text-[13px]">
              <i data-lucide="bot" class="text-base text-purple-600"></i>
              <span>Konfirmasi Otomatis via WhatsApp Business</span>
            </div>
            <p class="text-[12px] text-purple-900/80 leading-relaxed">
              Setelah transfer senilai <strong>${fmtPrice(total)}</strong>, cukup lampirkan foto bukti pembayaran di bawah. WhatsApp Business kami akan otomatis mengirimkan notifikasi dan kwitansi resmi langsung ke nomor WhatsApp Anda (${escapeHtml(order.phone || '-')}).
            </p>
          </div>
        </div>
      ` : `
        <!-- MODE C: WHATSAPP BIASA (MANUAL) -->
        <div class="px-5 pt-4 flex flex-col gap-3.5">
          ${qrisImage ? `
            <div class="bg-white rounded-[18px] border border-[#E6E9F2] p-4 flex flex-col items-center text-center">
              <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Kode QRIS Pembayaran</span>
              <p class="text-[14px] font-extrabold text-slate-900 mt-0.5">Scan QRIS ${escapeHtml(shortName)}</p>
              
              <div class="mt-3 p-3 bg-white rounded-2xl border-2 border-slate-100 shadow-sm max-w-[220px]">
                <img src="${escapeHtml(qrisImage)}" alt="QRIS Pembayaran" class="w-full aspect-square object-contain rounded-xl">
              </div>

              <a href="${escapeHtml(qrisImage)}" target="_blank" download="QRIS-${escapeHtml(shortName)}.png"
                class="mt-3 text-[12px] font-bold text-primary hover:underline flex items-center gap-1.5">
                <i data-lucide="download"></i>
                <span>Simpan Gambar QRIS</span>
              </a>
            </div>
          ` : ''}

          ${bankInfo ? `
            <div class="bg-white rounded-[18px] border border-[#E6E9F2] p-4 flex flex-col gap-2">
              <div class="flex items-center gap-2 text-slate-800 font-bold text-[13px]">
                <i data-lucide="landmark" class="text-primary"></i>
                <span>Rekening Resmi Organisasi</span>
              </div>
              <div class="bg-slate-50 rounded-xl p-3 border border-[#E6E9F2] text-[13px] text-slate-700 font-mono whitespace-pre-wrap leading-relaxed select-all" id="bank-info-box">
                ${escapeHtml(bankInfo)}
              </div>
            </div>
          ` : ''}

          <!-- STEPPER 3 LANGKAH -->
          <div class="bg-white rounded-[18px] border border-[#E6E9F2] p-4 flex flex-col gap-3">
            <h3 class="text-[13px] font-bold text-slate-800">Petunjuk Pembayaran 3 Langkah</h3>
            
            <div class="flex items-start gap-3">
              <div class="w-6 h-6 rounded-full bg-[var(--color-primary-10)] text-primary text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">1</div>
              <p class="text-[12px] text-slate-600 leading-relaxed flex-1">
                Lakukan transfer senilai <strong>${fmtPrice(total)}</strong> ke rekening atau scan kode QRIS di atas.
              </p>
            </div>

            <div class="flex items-start gap-3">
              <div class="w-6 h-6 rounded-full bg-[var(--color-primary-10)] text-primary text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">2</div>
              <p class="text-[12px] text-slate-600 leading-relaxed flex-1">
                Tekan tombol hijau <strong>Kirim Pesanan ke WhatsApp</strong> di bawah untuk chat langsung dengan pengurus. Rincian pesanan sudah tersusun otomatis!
              </p>
            </div>

            <div class="flex items-start gap-3">
              <div class="w-6 h-6 rounded-full bg-[var(--color-primary-10)] text-primary text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">3</div>
              <p class="text-[12px] text-slate-600 leading-relaxed flex-1">
                Setelah transfer, <strong>lampirkan foto bukti transfer langsung di chat WhatsApp</strong> tersebut. Tidak perlu mengunggah apa pun di aplikasi (verifikasi maksimal 1×24 jam).
              </p>
            </div>
          </div>
        </div>
      `)}

      <!-- STICKY FOOTER PEMBAYARAN -->
      <div class="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] bg-white border-t border-[#E6E9F2] px-5 py-3 z-30 flex flex-col gap-2 shadow-lg lg:static lg:z-auto lg:translate-x-0 lg:max-w-none lg:mx-5 lg:mt-4 lg:rounded-[18px] lg:border lg:shadow-xs lg:p-5">
        ${isGateway ? `
          <div class="grid grid-cols-2 gap-2">
            <button type="button" id="btn-check-qris-status"
              class="h-11 rounded-xl bg-primary text-primary-contrast font-bold text-[13px] flex items-center justify-center gap-1.5 active:scale-95 transition shadow-sm">
              <i data-lucide="refresh-cw" class="w-4 h-4"></i>
              <span>Cek Status Bayar</span>
            </button>
            <button type="button" id="btn-reload-qris"
              class="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[13px] flex items-center justify-center gap-1.5 active:scale-95 transition">
              <i data-lucide="qr-code" class="w-4 h-4"></i>
              <span>Muat Ulang QRIS</span>
            </button>
          </div>
        ` : (isWaBiz ? `
          <button type="button" id="btn-finish-wa-order"
            class="w-full h-12 rounded-xl bg-primary text-primary-contrast font-bold text-[14px] flex items-center justify-center gap-2 active:scale-95 transition shadow-sm">
            <i data-lucide="upload-cloud" class="text-lg"></i>
            <span>Lampirkan Bukti Transfer & Selesaikan</span>
          </button>
        ` : `
          <a href="${order.whatsappUrl || '#'}" target="_blank" rel="noopener noreferrer" id="btn-open-wa-order"
            class="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[14px] flex items-center justify-center gap-2 active:scale-95 transition shadow-sm">
            <i data-lucide="message-circle" class="text-lg"></i>
            <span>Kirim Pesanan & Bukti Bayar via WhatsApp</span>
          </a>
          <p class="text-center text-[11px] text-slate-400 leading-snug px-2">
            Transfer dulu, lalu lampirkan foto bukti transfer di chat WhatsApp pengurus. Tidak perlu unggah di aplikasi.
          </p>
        `)}
        <button type="button" id="btn-cancel-payment"
          class="w-full h-8 text-slate-400 hover:text-slate-600 font-medium text-[12px] flex items-center justify-center transition">
          <span>Kembali ke Etalase</span>
        </button>
      </div>

      <!-- MODAL LAMPIRAN BUKTI TRANSFER -->
      <div id="modal-upload-proof" class="fixed inset-0 z-[80] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 hidden">
        <div class="bg-white rounded-[24px] max-w-sm w-full p-5 border border-[#E6E9F2] shadow-2xl animate-in zoom-in-95 duration-200">
          <div class="flex items-center justify-between pb-3 border-b border-slate-100">
            <div class="flex items-center gap-2">
              <div class="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center text-sm font-bold">
                <i data-lucide="receipt"></i>
              </div>
              <h3 class="text-[15px] font-bold text-slate-800">Lampirkan Bukti Transfer</h3>
            </div>
            <button type="button" id="btn-close-proof-modal" class="text-slate-400 hover:text-slate-600 p-1">
              <i data-lucide="x" class="text-sm"></i>
            </button>
          </div>

          <div class="py-4 flex flex-col gap-3">
            <p class="text-[12px] text-slate-500 leading-relaxed">
              Unggah tangkapan layar (screenshot) transfer atau resi QRIS Anda agar pengurus segera memverifikasi pesanan <strong>${escapeHtml(orderCode)}</strong>.
            </p>

            <div class="border-2 border-dashed border-[#E6E9F2] hover:border-primary/50 rounded-2xl p-4 text-center cursor-pointer transition bg-slate-50 relative group" id="proof-drop-area">
              <input type="file" id="proof-file-input" accept="image/jpeg,image/png,image/webp" class="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10">
              <div id="proof-preview-container" class="hidden flex flex-col items-center">
                <img id="proof-preview-img" src="" alt="Bukti Transfer" class="max-h-40 rounded-xl object-contain border border-slate-200 shadow-xs mb-2">
                <span class="text-[11px] text-primary font-semibold">Klik untuk ganti foto</span>
              </div>
              <div id="proof-empty-placeholder" class="flex flex-col items-center py-2">
                <div class="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-2">
                  <i data-lucide="upload-cloud" class="text-xl"></i>
                </div>
                <span class="text-[13px] font-bold text-slate-700">Pilih Foto Bukti Transfer</span>
                <span class="text-[11px] text-slate-400 mt-0.5">Format JPG, PNG, atau WebP (Maks 5MB)</span>
              </div>
            </div>
          </div>

          <div class="flex flex-col gap-2 pt-2">
            <button type="button" id="btn-submit-proof"
              class="w-full h-11 rounded-xl bg-primary text-primary-contrast font-bold text-[13px] flex items-center justify-center gap-2 active:scale-95 transition shadow-sm">
              <i data-lucide="check-circle-2" class="text-base"></i>
              <span>Kirim Bukti Pembayaran</span>
            </button>
            <button type="button" id="btn-skip-proof"
              class="w-full h-9 rounded-xl text-slate-500 hover:text-slate-700 font-semibold text-[12px] transition">
              Selesaikan Tanpa Lampiran Foto
            </button>
          </div>
        </div>
      </div>

    </div>
  `;
}

// ─────────────────────────────────────────────
// 6. HASIL TRANSAKSI & KWITANSI RESMI 20 DIGIT
// ─────────────────────────────────────────────
export function renderTransactionResultView(org, status, productId) {
  const isSuccess = status === 'success' || status === 'sukses';
  const order = _currentOrder;
  const pMode = order.mode || org.treasury?.payment_mode || (org.treasury?.payment_gateway_enabled ? 'gateway' : 'wa_biasa');
  const isGateway = pMode === 'gateway' || order.gatewayEnabled;
  const isActuallyPaid = Boolean(order.isPaid && order.receiptNo);
  const shortName = org.meta?.shortName || org.meta?.name || 'Ormawa';
  const orgLogo = org.meta?.logo || 'ubhara-logo.png';

  const receiptNo = isActuallyPaid ? order.receiptNo : null;
  const showPaidBadge = isGateway ? isActuallyPaid : false;

  return `
    <div class="flex flex-col w-full min-w-0 min-h-[75vh] items-center justify-center px-4 py-8 pb-8" id="tx-result-root">
      <div class="w-full max-w-md flex flex-col items-center gap-4">

        <!-- STATUS HEADER -->
        <div class="flex flex-col items-center text-center">
          <div class="w-16 h-16 rounded-full flex items-center justify-center shadow-lg mb-3
            ${isSuccess && (!isGateway || isActuallyPaid) ? 'bg-emerald-500 shadow-emerald-500/20' : (isGateway && !isActuallyPaid ? 'bg-amber-500 shadow-amber-500/20' : 'bg-red-500 shadow-red-500/20')} animate-in zoom-in-75 duration-300">
            <i class="bi ${isSuccess && (!isGateway || isActuallyPaid) ? 'bi-check-lg' : (isGateway && !isActuallyPaid ? 'bi-hourglass-split' : 'bi-x-lg')} text-white text-3xl"></i>
          </div>
          <h1 class="text-[18px] sm:text-[20px] font-black text-slate-900">
            ${isGateway && !isActuallyPaid ? 'Menunggu Pembayaran QRIS' : (isSuccess ? 'Pesanan Berhasil Dicatat!' : 'Transaksi Belum Berhasil')}
          </h1>
          <p class="text-[12px] text-slate-500 mt-1 max-w-xs leading-relaxed">
            ${isGateway && !isActuallyPaid
              ? 'Pembayaran QRIS Anda belum terkonfirmasi lunas. Silakan selesaikan scan QRIS terlebih dahulu.'
              : (isSuccess
                  ? (isGateway
                      ? `Pembayaran Anda terverifikasi lunas! Tim ${escapeHtml(shortName)} akan segera mempersiapkan barang pesanan Anda.`
                      : `Bukti pesanan telah diterima! Pengurus ${escapeHtml(shortName)} segera memeriksa dan memvalidasi pembayaran Anda.`)
                  : 'Pembayaran belum dapat dikonfirmasi oleh sistem. Anda dapat mencoba kembali atau menghubungi admin.')}
          </p>
        </div>

        <!-- KWITANSI RESMI DIGITAL CARD (HANYA JIKA SUDAH LUNAS / TERCATAT) -->
        ${isSuccess ? `
          <div id="kwitansi-result-card" class="w-full bg-white rounded-[22px] border-2 border-slate-200 p-4 sm:p-5 shadow-md flex flex-col gap-3.5 relative overflow-hidden bg-gradient-to-b from-white to-slate-50/60">
            
            <!-- KOP KWITANSI -->
            <div class="flex items-center justify-between pb-3 border-b-2 border-dashed border-slate-200">
              <div class="flex items-center gap-2.5">
                <img src="${escapeHtml(orgLogo)}" alt="" class="size-10 object-contain rounded-lg" onerror="this.style.display='none'">
                <div>
                  <h3 class="text-xs font-black text-slate-900 uppercase tracking-tight">${escapeHtml(shortName)}</h3>
                  <p class="text-[10px] text-slate-500 font-bold">${receiptNo ? 'Kwitansi Resmi Merchandise' : 'Ringkasan Tagihan Pesanan'}</p>
                </div>
              </div>
              <div class="text-right">
                <span class="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Tanggal</span>
                <span class="text-[11px] font-mono font-bold text-slate-800">${new Date().toISOString().slice(0, 10)}</span>
              </div>
            </div>

            ${receiptNo ? `
              <!-- HERO NOMOR KWITANSI 20 DIGIT MURNI -->
              <div class="p-3 rounded-xl bg-slate-900 text-white flex flex-col items-center text-center gap-0.5 shadow-2xs">
                <span class="text-[9px] font-bold uppercase tracking-widest text-slate-400">Nomor Kwitansi Resmi (Pure Numbers)</span>
                <span class="text-sm sm:text-base font-mono font-black tracking-wider text-amber-300 select-all" id="result-receipt-no">
                  ${escapeHtml(receiptNo)}
                </span>
              </div>
            ` : ''}

            <!-- DATA TRANSAKSI -->
            <div class="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
              <div>
                <span class="text-[10px] text-slate-400 block">Kode Pesanan</span>
                <span class="font-mono font-bold text-slate-900">${escapeHtml(order.orderCode || 'ORD-MERCHANDISE')}</span>
              </div>
              <div>
                <span class="text-[10px] text-slate-400 block">Penerima</span>
                <span class="font-bold text-slate-900 truncate block">${escapeHtml(order.name || '-')}</span>
              </div>
              <div class="col-span-2 pt-1 border-t border-slate-200/50">
                <span class="text-[10px] text-slate-400 block">Status Pembayaran</span>
                <span class="inline-flex items-center gap-1 font-bold ${showPaidBadge ? 'text-emerald-700' : 'text-amber-700'}">
                  <i class="bi ${showPaidBadge ? 'bi-patch-check-fill' : 'bi-hourglass-split'}"></i>
                  <span>${showPaidBadge ? 'LUNAS (QRIS Verified)' : (isGateway ? 'Menunggu Pembayaran QRIS' : 'Menunggu Konfirmasi Pengurus')}</span>
                </span>
              </div>
            </div>

            <!-- TOTAL BIAYA -->
            <div class="flex items-center justify-between pt-1 border-t border-slate-100 text-xs">
              <span class="font-bold text-slate-600">Total Pembayaran</span>
              <span class="font-black text-primary text-base">${fmtPrice(order.total || 0)}</span>
            </div>

            <!-- JAMINAN PEMBUKUAN KAS -->
            <div class="pt-2 border-t border-dashed border-slate-200 flex items-center justify-between text-[10px] text-slate-400">
              <span>Status: Tercatat di Pembukuan Kas</span>
              <span class="font-mono">${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB</span>
            </div>
          </div>
        ` : ''}

        <!-- CTA & ACTION BUTTONS -->
        <div class="w-full flex flex-col gap-2.5 mt-1">
          ${isSuccess ? `
            <button type="button" id="btn-print-result-pdf"
              class="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-[13px] flex items-center justify-center gap-2 active:scale-95 transition shadow-sm">
              <i data-lucide="file-text" class="text-rose-400 text-base"></i>
              <span>Unduh Kwitansi PDF</span>
            </button>

            <a href="#/order-status/${encodeURIComponent(order.orderCode || '')}"
              class="w-full h-11 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary font-bold text-[13px] flex items-center justify-center gap-2 active:scale-95 transition">
              <i data-lucide="search" class="text-base"></i>
              <span>Lacak Status Pesanan (Guest)</span>
            </a>

            <div class="grid grid-cols-2 gap-2 mt-1">
              <a href="#/market"
                class="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition">
                <i data-lucide="store"></i>
                <span>Etalase Toko</span>
              </a>
              <a href="#/"
                class="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition">
                <i data-lucide="home"></i>
                <span>Beranda</span>
              </a>
            </div>
          ` : `
            <button type="button" id="btn-retry-payment"
              class="w-full h-12 rounded-xl bg-primary text-primary-contrast font-bold text-[14px] flex items-center justify-center gap-2 active:scale-95 transition shadow-sm">
              <i data-lucide="rotate-cw" class="text-base"></i>
              <span>Coba Bayar Lagi</span>
            </button>
            <a href="#/market"
              class="w-full h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[13px] flex items-center justify-center gap-2 active:scale-95 transition">
              <i data-lucide="store" class="text-base"></i>
              <span>Kembali ke Etalase</span>
            </a>
          `}
        </div>

      </div>
    </div>
  `;
}

function dateDigits() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${y}${m}${day}${h}${min}`;
}

// ─────────────────────────────────────────────
// EVENT LISTENERS: ETALASE
// ─────────────────────────────────────────────
export function attachMarketListeners(org) {
  const searchInput = document.getElementById('market-search-input');
  const clearBtn = document.getElementById('btn-market-search-clear');
  const grid = document.getElementById('market-grid');
  const emptyState = document.getElementById('market-empty');
  const countLabel = document.getElementById('market-count-label');

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      const q = searchInput.value.trim().toLowerCase();
      clearBtn?.classList.toggle('hidden', !q);
      filterMarket(q, org, grid, emptyState, countLabel);
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      clearBtn.classList.add('hidden');
      filterMarket('', org, grid, emptyState, countLabel);
    });
  }

  bindProductCardClicks();
}

function bindProductCardClicks() {
  const grid = document.getElementById('market-product-grid');
  if (grid) applyStagger(grid, '[data-product-card]', { delayStep: 35 });

  document.querySelectorAll('.product-link, [data-product-card]').forEach(card => {
    if (card.dataset.sharedBound) return;
    card.dataset.sharedBound = '1';
    card.addEventListener('click', (e) => {
      e.preventDefault();
      const id = card.dataset.id || card.getAttribute('href')?.replace('#/market/', '');
      if (id) {
        const coverEl = card.querySelector(`[data-shared-cover="product-cover-${id}"]`);
        const titleEl = card.querySelector(`[data-shared-title="product-title-${id}"]`);
        navigateWithSharedElement(`#/market/${id}`, [
          { el: coverEl, name: `product-cover-${id}` },
          { el: titleEl, name: `product-title-${id}` }
        ]);
      }
    });
  });
}

function filterMarket(query, org, grid, emptyState, countLabel) {
  const products = org.products || [];
  let filtered = products;
  if (query) {
    filtered = filtered.filter(p => (p.name || '').toLowerCase().includes(query) || (p.category || '').toLowerCase().includes(query));
  }
  if (grid) {
    grid.innerHTML = renderProductGrid(filtered);
    bindProductCardClicks();
  }
  if (emptyState) {
    emptyState.classList.toggle('hidden', filtered.length > 0);
  }
  if (countLabel) {
    countLabel.textContent = filtered.length + ' produk';
  }
}

// ─────────────────────────────────────────────
// EVENT LISTENERS: DETAIL PRODUK
// ─────────────────────────────────────────────
export function attachProductDetailListeners(org, productId) {
  const products = org.products || [];
  const prod = products.find(p => String(p.id) === String(productId) || p.slug === productId) || _detailState.product;
  if (!prod) return;

  // Pengaturan Qty
  const qtyDisplay = document.getElementById('qty-display');
  const totalLabel = document.getElementById('detail-total-price');

  document.getElementById('btn-qty-minus')?.addEventListener('click', () => {
    if (_detailState.qty > 1) {
      _detailState.qty--;
      if (qtyDisplay) qtyDisplay.textContent = _detailState.qty;
      if (totalLabel) totalLabel.textContent = fmtPrice(prod.price * _detailState.qty);
    }
  });

  document.getElementById('btn-qty-plus')?.addEventListener('click', () => {
    const max = prod.stock || 99;
    if (_detailState.qty < max) {
      _detailState.qty++;
      if (qtyDisplay) qtyDisplay.textContent = _detailState.qty;
      if (totalLabel) totalLabel.textContent = fmtPrice(prod.price * _detailState.qty);
    }
  });

  // Tambah ke Keranjang
  document.getElementById('btn-add-to-cart')?.addEventListener('click', () => {
    addToCart(org, {
      productId: prod.id,
      name: prod.name,
      category: prod.category,
      price: prod.price,
      variant: '',
      qty: _detailState.qty,
      image: prod.image,
      maxStock: prod.stock || 99
    });
    showToast(`${_detailState.qty}x ${prod.name} ditambahkan ke keranjang`, 'success');
  });

  // Beli Sekarang -> langsung ke checkout khusus produk ini (TIDAK dimasukkan ke keranjang belanja)
  document.getElementById('btn-buy-now')?.addEventListener('click', () => {
    setDirectCheckoutItem(org, {
      productId: prod.id,
      name: prod.name,
      category: prod.category || '',
      price: Number(prod.price) || 0,
      variant: _detailState.variant || '',
      qty: Math.max(1, _detailState.qty || 1),
      image: prod.image || '',
      maxStock: prod.stock || 99
    });
    window.location.hash = `#/market/${prod.id}/checkout`;
  });
}

// ─────────────────────────────────────────────
// EVENT LISTENERS: KERANJANG
// ─────────────────────────────────────────────
export function attachCartListeners(org) {
  // Stepper Minus
  document.querySelectorAll('.btn-cart-minus').forEach(btn => {
    btn.addEventListener('click', () => {
      const pId = btn.dataset.id;
      const variant = btn.dataset.variant;
      updateCartQty(org, pId, variant, -1);
      // Re-render keranjang
      const root = document.getElementById('content-container');
      if (root) {
        root.innerHTML = renderCartView(org);
        attachCartListeners(org);
      }
    });
  });

  // Stepper Plus
  document.querySelectorAll('.btn-cart-plus').forEach(btn => {
    btn.addEventListener('click', () => {
      const pId = btn.dataset.id;
      const variant = btn.dataset.variant;
      updateCartQty(org, pId, variant, 1);
      const root = document.getElementById('content-container');
      if (root) {
        root.innerHTML = renderCartView(org);
        attachCartListeners(org);
      }
    });
  });

  // Hapus Satu Item
  document.querySelectorAll('.btn-remove-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const pId = btn.dataset.id;
      const variant = btn.dataset.variant;
      removeFromCart(org, pId, variant);
      showToast('Barang dihapus dari keranjang', 'info');
      const root = document.getElementById('content-container');
      if (root) {
        root.innerHTML = renderCartView(org);
        attachCartListeners(org);
      }
    });
  });

  // Hapus Semua
  document.getElementById('btn-clear-cart')?.addEventListener('click', async () => {
    if (await showConfirmModal({ title: 'Kosongkan Keranjang', message: 'Kosongkan semua barang di keranjang?', confirmText: 'Kosongkan' })) {
      clearCart(org);
      showToast('Keranjang telah dikosongkan', 'info');
      const root = document.getElementById('content-container');
      if (root) {
        root.innerHTML = renderCartView(org);
        attachCartListeners(org);
      }
    }
  });
}

// ─────────────────────────────────────────────
// EVENT LISTENERS: CHECKOUT
// ─────────────────────────────────────────────
export function attachCheckoutListeners(org, productId) {
  const btn = document.getElementById('btn-confirm-checkout');
  if (!btn) return;

  const isDirectBuy = Boolean(productId);

  btn.addEventListener('click', async () => {
    let cartItems = [];

    if (isDirectBuy) {
      const directItem = getDirectCheckoutItem(org);
      if (directItem && String(directItem.productId) === String(productId)) {
        cartItems = [directItem];
      } else {
        const prod = (org.products || []).find(p => String(p.id) === String(productId) || p.slug === productId);
        if (prod) {
          cartItems = [{
            productId: prod.id,
            name: prod.name,
            category: prod.category || '',
            price: Number(prod.price) || 0,
            variant: prod.variants?.[0] || '',
            qty: 1,
            image: prod.image || '',
            maxStock: prod.stock || 99
          }];
        }
      }
    } else {
      cartItems = getCart(org);
    }

    if (!cartItems.length) {
      showToast('Tidak ada barang untuk di-checkout', 'warning');
      return;
    }

    const name = document.getElementById('checkout-name')?.value.trim() || '';
    const phone = document.getElementById('checkout-phone')?.value.trim() || '';
    const address = document.getElementById('checkout-address')?.value.trim() || '';
    const notes = document.getElementById('checkout-notes')?.value.trim() || '';

    if (!name) { showToast('Masukkan nama lengkap penerima', 'warning'); return; }
    if (!phone || phone.length < 9) { showToast('Masukkan nomor WhatsApp yang valid', 'warning'); return; }
    if (!address) { showToast('Masukkan alamat / lokasi pengiriman', 'warning'); return; }

    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="animate-spin"></i> <span>Menyimpan Pesanan...</span>`;

    try {
      const isGateway = !!org.treasury?.payment_gateway_enabled;
      const payload = {
        name,
        phone,
        address,
        notes,
        payment_method: isGateway ? 'Payment Gateway (Otomatis)' : 'Transfer QRIS / Manual (WhatsApp)',
        items: cartItems.map(i => ({
          product_id: Number(i.productId),
          qty: Number(i.qty) || 1,
          variant: i.variant || ''
        }))
      };

      const res = await fetch('api/index.php?action=store-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (data?.success) {
        if (isDirectBuy) {
          // Beli langsung: bersihkan sesi beli langsung saja, JANGAN hapus isi keranjang belanja pengguna!
          clearDirectCheckoutItem(org);
        } else {
          // Checkout dari keranjang: kosongkan keranjang belanja
          clearCart(org);
        }

        _currentOrder = {
          orderId: data.order_id,
          orderCode: data.order_code,
          total: data.total,
          gatewayEnabled: data.gateway_enabled,
          mode: data.mode,
          whatsappUrl: data.whatsapp_url,
          manualQrisImage: data.manual_qris_image || '',
          bankInfo: data.bank_info || '',
          items: data.items || [],
          name,
          phone,
          address,
          notes,
          productId: isDirectBuy ? productId : null,
          qris: null,
          isPaid: false,
          receiptNo: null
        };

        // Jika mode QRIS Payment Gateway aktif, langsung buat QRIS di Core API sebelum pindah halaman
        if (isGateway || data.mode === 'gateway') {
          try {
            const qrisRes = await fetch('api/index.php?action=payment-gateway-qris', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                type: 'order',
                order_id: Number(data.order_id || 0),
                order_code: data.order_code || '',
                phone
              })
            });
            const qrisData = await qrisRes.json();
            if (qrisRes.ok && qrisData?.success) {
              _currentOrder.qris = qrisData;
            }
          } catch (_) {}
        }

        setActiveOrderSession(_currentOrder);
        window.location.hash = isDirectBuy ? `#/market/${productId}/pembayaran` : `#/market/pembayaran`;
      } else {
        showToast(data?.message || 'Gagal menyimpan pesanan', 'error');
      }
    } catch (e) {
      console.error(e);
      showToast('Gagal menghubungi server', 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<i data-lucide="lock" class="text-base"></i> <span>Buat Pesanan & Bayar</span>`;
      }
    }
  });
}

// ─────────────────────────────────────────────
// EVENT LISTENERS: PEMBAYARAN
// ─────────────────────────────────────────────
export function attachPaymentListeners(org, productId) {
  // Salin Kode Order
  document.getElementById('btn-copy-code')?.addEventListener('click', () => {
    const code = _currentOrder.orderCode || '';
    if (code) {
      navigator.clipboard?.writeText(code);
      showToast('Kode pesanan disalin!', 'info');
    }
  });

  // Salin Nominal
  document.getElementById('btn-copy-total')?.addEventListener('click', () => {
    const total = _currentOrder.total || 0;
    if (total) {
      navigator.clipboard?.writeText(String(total));
      showToast('Nominal disalin: Rp ' + Number(total).toLocaleString('id-ID'), 'info');
    }
  });

  // Mode QRIS Kustom: Muat QRIS jika belum ada & jalankan auto-polling status pembayaran
  let _qrisPollTimer = null;
  let _qrisCountdownTimer = null;

  const stopQrisTimers = () => {
    if (_qrisPollTimer) { clearInterval(_qrisPollTimer); _qrisPollTimer = null; }
    if (_qrisCountdownTimer) { clearInterval(_qrisCountdownTimer); _qrisCountdownTimer = null; }
  };

  const renderQrisIntoDom = async (qrisData) => {
    const wrap = document.getElementById('qris-image-wrapper');
    const errBox = document.getElementById('qris-error-box');
    const cdEl = document.getElementById('qris-countdown');
    if (errBox) errBox.classList.add('hidden');

    if (wrap && (qrisData?.qr_string || qrisData?.qr_url)) {
      await renderQrisSvg(wrap, qrisData.qr_string, qrisData.qr_url);
    }

    if (cdEl && qrisData?.expiry_time) {
      const targetTs = new Date(qrisData.expiry_time.replace(' ', 'T') + '+07:00').getTime();
      const tick = () => {
        const diff = Math.max(0, Math.floor((targetTs - Date.now()) / 1000));
        if (diff <= 0) {
          cdEl.textContent = 'Kedaluwarsa';
          clearInterval(_qrisCountdownTimer);
          return;
        }
        const mm = String(Math.floor(diff / 60)).padStart(2, '0');
        const ss = String(diff % 60).padStart(2, '0');
        cdEl.textContent = `Berlaku ${mm}:${ss}`;
      };
      clearInterval(_qrisCountdownTimer);
      tick();
      _qrisCountdownTimer = setInterval(tick, 1000);
    }
  };

  const requestFreshQris = async (forceNew = false) => {
    const wrap = document.getElementById('qris-image-wrapper');
    const errBox = document.getElementById('qris-error-box');
    if (wrap) {
      wrap.innerHTML = `<div class="flex flex-col items-center gap-2 text-slate-400"><i data-lucide="loader-2" class="w-7 h-7 animate-spin text-primary"></i><span class="text-[11px] font-semibold">Membuat QRIS...</span></div>`;
    }
    try {
      const res = await fetch('api/index.php?action=payment-gateway-qris', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'order',
          order_id: Number(_currentOrder.orderId || 0),
          order_code: _currentOrder.orderCode || '',
          phone: _currentOrder.phone || '',
          force_new: forceNew
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        const err = new Error(data?.message || 'Gagal memuat pembayaran gateway');
        err.fallbackSnap = Boolean(data?.fallback_snap);
        err.provider = data?.provider || '';
        throw err;
      }
      if (data.already_paid) {
        _currentOrder.isPaid = true;
        _currentOrder.receiptNo = data.receipt_no;
        setActiveOrderSession(_currentOrder);
        stopQrisTimers();
        window.location.hash = `#/market/sukses`;
        return;
      }
      _currentOrder.qris = data;
      setActiveOrderSession(_currentOrder);
      renderQrisIntoDom(data);
    } catch (err) {
      if (wrap) {
        wrap.innerHTML = `<div class="flex flex-col items-center gap-1.5 text-rose-500 px-3 text-center"><i data-lucide="alert-circle" class="w-7 h-7"></i><span class="text-[11px] font-bold">QRIS Gagal Dimuat</span></div>`;
      }
      if (errBox) {
        if (err.fallbackSnap) {
          const gwLabel = err.provider === 'doku' ? 'DOKU Checkout' : 'Midtrans Snap';
          errBox.innerHTML = `
            <div class="flex flex-col items-center gap-2">
              <span>${escapeHtml(err.message || `Silakan lanjutkan pembayaran via ${gwLabel}.`)}</span>
              <button type="button" id="btn-market-fallback-snap" class="px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs shadow-xs transition active:scale-95">
                Bayar via ${gwLabel}
              </button>
            </div>
          `;
          document.getElementById('btn-market-fallback-snap')?.addEventListener('click', async () => {
            const snapBtn = document.getElementById('btn-market-fallback-snap');
            if (snapBtn) { snapBtn.disabled = true; snapBtn.textContent = `Membuka ${gwLabel}...`; }
            try {
              await openMidtransSnapFallback({
                type: 'order',
                orderId: _currentOrder.orderId,
                orderCode: _currentOrder.orderCode,
                phone: _currentOrder.phone || '',
                onSettled: () => checkQrisPaymentStatus(true),
                onPending: () => checkQrisPaymentStatus(false),
                onError: (e) => showToast(e?.message || `Pembayaran ${gwLabel} gagal`, 'error')
              });
            } catch (snapErr) {
              showToast(snapErr?.message || `Gagal membuka ${gwLabel}`, 'error');
            } finally {
              if (snapBtn) { snapBtn.disabled = false; snapBtn.textContent = `Bayar via ${gwLabel}`; }
            }
          });
        } else {
          errBox.textContent = err.message || 'Gagal memuat QRIS';
        }
        errBox.classList.remove('hidden');
      }
    }
  };

  const checkQrisPaymentStatus = async (manual = false) => {
    if (!document.getElementById('payment-view-root')) {
      stopQrisTimers();
      return;
    }
    if (!_currentOrder.orderCode) return;
    try {
      const res = await fetch('api/index.php?action=payment-gateway-check-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'order',
          order_code: _currentOrder.orderCode,
          midtrans_order_id: _currentOrder.qris?.midtrans_order_id || _currentOrder.orderCode
        })
      });
      const data = await res.json();
      if (data?.settled) {
        stopQrisTimers();
        _currentOrder.isPaid = true;
        _currentOrder.receiptNo = data.receipt_no;
        setActiveOrderSession(_currentOrder);
        showToast(data.message || 'Pembayaran QRIS berhasil! Pesanan lunas.', 'success');
        window.location.hash = `#/market/sukses`;
      } else if (manual) {
        showToast(data?.message || 'Pembayaran QRIS belum terdeteksi lunas', 'info');
      }
    } catch (_) {
      if (manual) showToast('Gagal memeriksa status pembayaran', 'error');
    }
  };

  if (document.getElementById('qris-image-wrapper')) {
    if (_currentOrder.qris?.qr_string || _currentOrder.qris?.qr_url) {
      renderQrisIntoDom(_currentOrder.qris);
    } else {
      requestFreshQris(false);
    }
    _qrisPollTimer = setInterval(() => checkQrisPaymentStatus(false), 4000);
  }

  document.getElementById('btn-check-qris-status')?.addEventListener('click', () => checkQrisPaymentStatus(true));
  document.getElementById('btn-reload-qris')?.addEventListener('click', () => requestFreshQris(true));

  // Mode WA: Lampirkan Bukti / Selesaikan Pesanan
  const modalProof = document.getElementById('modal-upload-proof');
  const fileInput = document.getElementById('proof-file-input');
  const previewContainer = document.getElementById('proof-preview-container');
  const previewImg = document.getElementById('proof-preview-img');
  const placeholder = document.getElementById('proof-empty-placeholder');
  let selectedProofFile = null;

  document.getElementById('btn-finish-wa-order')?.addEventListener('click', () => {
    if (modalProof) {
      modalProof.classList.remove('hidden');
    }
  });

  document.getElementById('btn-close-proof-modal')?.addEventListener('click', () => {
    if (modalProof) modalProof.classList.add('hidden');
  });

  fileInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) {
      selectedProofFile = file;
      const reader = new FileReader();
      reader.onload = (re) => {
        if (previewImg) previewImg.src = re.target.result;
        if (previewContainer) previewContainer.classList.remove('hidden');
        if (placeholder) placeholder.classList.add('hidden');
      };
      reader.readAsDataURL(file);
    }
  });

  // Kirim Bukti Transfer ke Backend
  document.getElementById('btn-submit-proof')?.addEventListener('click', async () => {
    if (!selectedProofFile) {
      showToast('Pilih foto bukti transfer atau klik "Selesaikan Tanpa Lampiran Foto"', 'warning');
      return;
    }

    const btnSubmit = document.getElementById('btn-submit-proof');
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.innerHTML = `<i data-lucide="loader-2" class="animate-spin"></i> <span>Mengunggah Bukti...</span>`;
    }

    try {
      const formData = new FormData();
      formData.append('order_id', _currentOrder.orderId || 0);
      formData.append('order_code', _currentOrder.orderCode || '');
      formData.append('phone', _currentOrder.phone || '');
      formData.append('proof_file', selectedProofFile);

      const res = await fetch('api/index.php?action=store-upload-proof', {
        method: 'POST',
        credentials: 'same-origin',
        body: formData
      });
      const data = await res.json();

      if (data?.success) {
        showToast('Bukti pembayaran diunggah! Menunggu verifikasi pengurus.', 'success');
        if (modalProof) modalProof.classList.add('hidden');
        window.location.hash = `#/market/sukses`;
      } else {
        showToast(data?.message || 'Gagal mengunggah bukti transfer', 'error');
      }
    } catch (e) {
      console.error(e);
      showToast('Gagal menghubungi server untuk unggah bukti', 'error');
    } finally {
      if (btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.innerHTML = `<i data-lucide="check-circle-2" class="text-base"></i> <span>Kirim Bukti Pembayaran</span>`;
      }
    }
  });

  // Selesaikan Tanpa Lampiran Foto (Skip)
  document.getElementById('btn-skip-proof')?.addEventListener('click', () => {
    if (modalProof) modalProof.classList.add('hidden');
    window.location.hash = `#/market/sukses`;
  });

  // Batalkan / Kembali ke Etalase
  document.getElementById('btn-cancel-payment')?.addEventListener('click', () => {
    window.location.hash = `#/market`;
  });
}

// ─────────────────────────────────────────────
// EVENT LISTENERS: HASIL TRANSAKSI
// ─────────────────────────────────────────────
export function attachTransactionResultListeners(org, productId) {
  document.getElementById('btn-retry-payment')?.addEventListener('click', () => {
    window.location.hash = `#/market/pembayaran`;
  });

  // Download / Print Kwitansi PDF
  document.getElementById('btn-print-result-pdf')?.addEventListener('click', () => {
    const card = document.getElementById('kwitansi-result-card');
    if (!card) return;

    const receiptNo = document.getElementById('result-receipt-no')?.textContent?.trim() || _currentOrder.orderCode;
    const printWin = window.open('', '_blank', 'width=700,height=850');
    if (!printWin) {
      showToast('Izinkan popup browser untuk mengunduh kwitansi PDF', 'warning');
      return;
    }

    printWin.document.write(`
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <title>Kwitansi - ${escapeHtml(receiptNo)}</title>
        <style>
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            margin: 0;
            padding: 24px;
            background: #fff;
            color: #0f172a;
          }
          .receipt-box {
            max-width: 580px;
            margin: 0 auto;
            border: 1px solid #cbd5e1;
            padding: 24px;
            border-radius: 16px;
          }
          @media print {
            body { padding: 0; }
            .receipt-box { border: none; padding: 0; }
          }
        </style>
        <link rel="stylesheet" href="assets/css/main.css">
      </head>
      <body>
        <div class="receipt-box">
          ${card.innerHTML}
        </div>
        <script>
          window.onload = function() {
            window.print();
            setTimeout(function() { window.close(); }, 600);
          };
        <\/script>
      </body>
      </html>
    `);
    printWin.document.close();
  });
}
