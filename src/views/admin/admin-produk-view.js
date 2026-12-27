/**
 * Ormawa 2.0 - Admin Katalog Produk (Kewirausahaan / Toko)
 */
import { escapeHtml, resolvePhotoUrl } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { renderErrorState } from '../../components/empty-state.js';
import { showConfirmModal } from '../../components/confirm-modal.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { attachAdminDrawerListeners } from '../../components/admin-shell.js';
import { refreshIcons } from '../../core/icons.js';

let _productsData = { products: [] };

export function renderAdminProdukView(org) {
  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-produk-root">
      <div class="p-4 lg:p-6 flex flex-col gap-3 pb-20 lg:pb-10">
        <div class="flex items-center justify-between gap-2 px-1">
          <span class="text-xs font-bold text-slate-500">
            Total <span id="count-total-products" class="text-slate-900 font-black">0</span> produk
          </span>
          <a href="#/admin/pesanan" class="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1">
            <span>Lihat Pesanan Masuk</span>
            <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
          </a>
        </div>

        <div id="produk-list-container" class="flex flex-col lg:grid lg:grid-cols-2 xl:grid-cols-3 gap-3 lg:gap-4">
          <div class="lg:col-span-full bg-white rounded-[20px] p-8 text-center border border-[#E6E9F2] text-xs text-slate-400">
            Memuat katalog produk...
          </div>
        </div>
      </div>

      <!-- STICKY FAB -->
      <a href="#/admin/produk/tambah" id="btn-add-product"
        class="fixed bottom-20 right-4 lg:bottom-8 lg:right-8 z-40 size-14 rounded-full bg-primary text-primary-contrast shadow-xl flex items-center justify-center text-2xl active:scale-95 transition"
        aria-label="Upload Produk Baru" title="Upload Produk Baru">
        <i data-lucide="plus"></i>
      </a>
    </div>
  `;
}

function renderProductCards() {
  const products = _productsData.products || [];
  if (!products.length) {
    return `
      <div class="lg:col-span-full bg-white rounded-[20px] p-8 text-center border border-[#E6E9F2]">
        <div class="size-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
          <i data-lucide="package" class="w-6 h-6"></i>
        </div>
        <p class="font-extrabold text-slate-800 text-sm">Belum Ada Produk</p>
        <p class="text-xs text-slate-500 mt-1">Tekan tombol + di kanan bawah untuk menambahkan merchandise.</p>
      </div>
    `;
  }

  return products.map(p => {
    const isPO = p.status === 'Pre-Order';
    const isOut = Number(p.stock || 0) <= 0 && !isPO;
    const statusBadge = isPO
      ? '<span class="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-bold">Pre-Order</span>'
      : isOut
      ? '<span class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[11px] font-bold">Habis</span>'
      : '<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[11px] font-bold">Ready</span>';

    return `
      <div class="bg-white rounded-[18px] p-3.5 border border-[#E6E9F2] shadow-2xs flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="size-14 rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden shrink-0 border border-slate-100">
            ${(p.image_path || p.image) ? `<img src="${escapeHtml(resolvePhotoUrl(p.image_path || p.image))}" class="w-full h-full object-cover">` : `<i data-lucide="shopping-cart" class="w-6 h-6 text-slate-400"></i>`}
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 mb-0.5">
              ${statusBadge}
              <span class="text-[11px] font-bold text-slate-400 uppercase">${escapeHtml(p.category || 'Merch')}</span>
            </div>
            <h4 class="font-black text-slate-900 text-xs leading-snug truncate">${escapeHtml(p.name)}</h4>
            <div class="text-xs font-black text-primary mt-1">
              Rp\u00a0${Number(p.price || 0).toLocaleString('id-ID')}
              <span class="text-[11px] font-normal text-slate-400 ml-1">Stok: ${p.stock || 0}</span>
            </div>
          </div>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <a href="#/admin/produk/edit/${p.id}" class="size-8 rounded-lg text-slate-600 hover:bg-slate-100 flex items-center justify-center transition"
            title="Edit Produk">
            <i data-lucide="edit-3" class="w-4 h-4"></i>
          </a>
          <button type="button" class="btn-delete-product size-8 rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center transition" data-id="${p.id}" title="Hapus Produk" aria-label="Hapus Produk">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

async function loadProductsData() {
  const container = document.getElementById('produk-list-container');
  try {
    const res = await adminAuth.fetchApi('api/index.php?action=admin-products');
    if (!res || res.error || !Array.isArray(res.products)) {
      const msg = res?.message || 'Gagal memuat daftar produk.';
      showToast(msg, 'error');
      if (container) {
        container.innerHTML = renderErrorState({ title: 'Gagal Memuat Produk', description: msg, retryId: 'btn-retry-produk' });
        document.getElementById('btn-retry-produk')?.addEventListener('click', loadProductsData);
      }
      return;
    }
    _productsData = res;
    const countEl = document.getElementById('count-total-products');
    if (countEl) countEl.textContent = res.products.length;

    if (container) {
      container.innerHTML = renderProductCards();
      refreshIcons(container);
    }
  } catch (err) {
    console.error('Error loadProductsData:', err);
    showToast('Terjadi kesalahan jaringan saat memuat produk', 'error');
    if (container) {
      container.innerHTML = renderErrorState({ title: 'Gagal Memuat Produk', description: 'Koneksi ke server gagal. Silakan coba lagi.', retryId: 'btn-retry-produk' });
      document.getElementById('btn-retry-produk')?.addEventListener('click', loadProductsData);
    }
  }
}

export function attachAdminProdukListeners() {
  attachAdminDrawerListeners();
  loadProductsData();

  const container = document.getElementById('produk-list-container');
  container?.addEventListener('click', async (e) => {
    const delBtn = e.target.closest('.btn-delete-product');
    if (!delBtn) return;

    const id = delBtn.dataset.id;
    if (!(await showConfirmModal({ title: 'Hapus Produk', message: 'Yakin ingin menghapus produk ini?', confirmText: 'Hapus' }))) return;
    delBtn.disabled = true;
    try {
      const res = await adminAuth.fetchApi(`api/index.php?action=admin-products&id=${id}`, { method: 'DELETE' });
      if (res?.success) {
        showToast('Produk dihapus', 'success');
        await loadProductsData();
      } else {
        showToast(res?.message || 'Gagal menghapus produk', 'error');
      }
    } catch (err) {
      showToast('Gagal menghapus produk', 'error');
    } finally {
      delBtn.disabled = false;
    }
  });
}
