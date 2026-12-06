/**
 * Ormawa 2.0 - Admin Tambah / Edit Produk View (Dedicated Page)
 * Rute: #/admin/produk/tambah | #/admin/produk/edit/:id
 */
import { escapeHtml, formatRibuan, parseRibuan, resolvePhotoUrl } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { router } from '../../core/router.js';
import { renderCustomDropdown, initCustomDropdowns, setDropdownValue } from '../../core/dropdown.js';

let _editingProductId = null;
let _productData = null;

export function renderAdminProdukFormView(org, { id = null } = {}) {
  _editingProductId = id ? Number(id) : null;
  const isEdit = !!_editingProductId;
  const title = isEdit ? 'Edit Produk Merchandise' : 'Upload Produk Baru';

  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-produk-form-root">
      <!-- MAIN FORM CONTAINER -->
      <div class="max-w-2xl lg:max-w-4xl mx-auto w-full p-4 lg:p-6 flex flex-col gap-5 pb-6 pt-5">
        <form id="form-admin-product" class="flex flex-col gap-5">
          <input type="hidden" id="form-prod-id" value="${_editingProductId || ''}">

          <!-- CARD 1: FOTO PRODUK -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <label class="text-xs font-black uppercase tracking-wider text-slate-700">Foto Produk Merchandise</label>
              <span class="text-[11px] text-slate-400">JPG, PNG (Maks 5MB)</span>
            </div>

            <div class="border-2 border-dashed border-slate-200 hover:border-primary/50 rounded-2xl p-6 text-center bg-slate-50/70 hover:bg-slate-50 transition cursor-pointer relative" id="form-prod-drop-zone">
              <input type="file" id="form-prod-image-file" accept="image/*" class="hidden">
              
              <div class="flex flex-col items-center gap-2" id="form-prod-placeholder">
                <div class="size-12 rounded-2xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center text-2xl shadow-2xs">
                  <i data-lucide="upload-cloud"></i>
                </div>
                <div>
                  <p class="text-xs font-bold text-slate-800">Klik atau geser foto ke sini untuk upload</p>
                  <p class="text-[11px] text-slate-400 mt-0.5">Rasio 1:1 atau 4:3 disarankan</p>
                </div>
              </div>

              <div id="form-prod-preview-wrapper" class="hidden flex-col items-center gap-3">
                <img id="form-prod-img-preview" src="" alt="Pratinjau Foto" class="max-h-56 w-auto object-contain rounded-xl border border-slate-200 shadow-xs">
                <button type="button" id="btn-remove-photo" class="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 text-xs font-bold transition flex items-center gap-1.5">
                  <i data-lucide="trash-2"></i>
                  <span>Ganti / Hapus Foto</span>
                </button>
              </div>
            </div>
            <input type="hidden" id="form-prod-image-url" value="">
          </div>

          <!-- CARD 2: INFORMASI UTAMA -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Informasi & Detail Produk</span>

            <!-- NAMA PRODUK -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-prod-name">Nama Produk Merchandise *</label>
              <input type="text" id="form-prod-name" required placeholder="Contoh: Jaket Hoodie Resmi Kabinet Sinergi"
                class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
            </div>

            <!-- KATEGORI & STATUS STOK -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1">Kategori Produk</label>
                ${renderCustomDropdown({
                  id: 'form-prod-category',
                  value: 'Apparel',
                  icon: 'bi-tag',
                  options: [
                    { value: 'Apparel', label: 'Apparel / Pakaian', icon: 'bi-bag' },
                    { value: 'Merchandise', label: 'Merchandise & Aksesoris', icon: 'bi-stars' },
                    { value: 'Stationery', label: 'Stationery / Alat Tulis', icon: 'bi-pen' },
                    { value: 'Lainnya', label: 'Lain-lain', icon: 'bi-three-dots' }
                  ]
                })}
              </div>

              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1">Status Ketersediaan</label>
                ${renderCustomDropdown({
                  id: 'form-prod-status',
                  value: 'ready',
                  icon: 'bi-check-circle',
                  options: [
                    { value: 'ready', label: 'Ready Stock', icon: 'bi-check-circle' },
                    { value: 'preorder', label: 'Pre-Order (PO)', icon: 'bi-clock-history' },
                    { value: 'habis', label: 'Habis / Out of Stock', icon: 'bi-x-circle' }
                  ]
                })}
              </div>
            </div>

            <!-- HARGA & JUMLAH STOK -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-prod-price">Harga Jual (Rp) *</label>
                <div class="relative">
                  <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">Rp</span>
                  <input type="text" inputmode="numeric" data-format-ribuan id="form-prod-price" required placeholder="150.000"
                    class="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
                </div>
              </div>

              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-prod-stock">Stok Tersedia *</label>
                <input type="text" inputmode="numeric" data-format-ribuan id="form-prod-stock" required placeholder="50"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>
            </div>

            <!-- DESKRIPSI PRODUK -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-prod-desc">Deskripsi & Spesifikasi Produk</label>
              <textarea id="form-prod-desc" rows="4" placeholder="Jelaskan material bahan (fleece katun, combed 30s), rincian ukuran (S/M/L/XL), petunjuk PO, dll..."
                class="w-full p-3.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition leading-relaxed"></textarea>
            </div>
          </div>

          <!-- BOTTOM ACTION BUTTONS -->
          <div class="grid grid-cols-2 gap-3 mt-3">
            <a href="#/admin/produk" class="h-12 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-2xs transition active:scale-95">
              <i data-lucide="x-circle" class="text-base text-slate-400"></i>
              <span>Batal</span>
            </a>
            <button type="submit" id="btn-save-bottom" class="h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition active:scale-95">
              <i data-lucide="upload-cloud" class="text-base"></i>
              <span class="truncate">${isEdit ? 'Perbarui Produk' : 'Simpan Produk'}</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  `;
}

export async function attachAdminProdukFormListeners() {
  initCustomDropdowns(document);

  const fileInput = document.getElementById('form-prod-image-file');
  const dropZone = document.getElementById('form-prod-drop-zone');
  const placeholder = document.getElementById('form-prod-placeholder');
  const previewWrapper = document.getElementById('form-prod-preview-wrapper');
  const imgPreview = document.getElementById('form-prod-img-preview');
  const imageUrlInput = document.getElementById('form-prod-image-url');
  const removePhotoBtn = document.getElementById('btn-remove-photo');
  const form = document.getElementById('form-admin-product');

  // Click dropzone to open file dialog
  dropZone?.addEventListener('click', (e) => {
    if (e.target === removePhotoBtn || removePhotoBtn?.contains(e.target)) return;
    fileInput?.click();
  });

  // Handle file select
  fileInput?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        showToast('Ukuran foto maksimal 5MB', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = (evt) => {
        imgPreview.src = evt.target.result;
        imageUrlInput.value = evt.target.result;
        placeholder.classList.add('hidden');
        previewWrapper.classList.remove('hidden');
      };
      reader.readAsDataURL(file);
    }
  });

  // Remove photo button
  removePhotoBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    imgPreview.src = '';
    imageUrlInput.value = '';
    if (fileInput) fileInput.value = '';
    previewWrapper.classList.add('hidden');
    placeholder.classList.remove('hidden');
  });

  // If editing an existing product, populate the data
  if (_editingProductId) {
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-products');
      const found = res?.products?.find(p => Number(p.id) === Number(_editingProductId));
      if (found) {
        document.getElementById('form-prod-name').value = found.name || '';
        document.getElementById('form-prod-price').value = formatRibuan(found.price || 0);
        document.getElementById('form-prod-stock').value = formatRibuan(found.stock || 0);
        document.getElementById('form-prod-desc').value = found.description || '';
        
        const existingImg = found.image_path || found.image || '';
        if (existingImg) {
          imageUrlInput.value = existingImg;
          imgPreview.src = resolvePhotoUrl(existingImg);
          placeholder.classList.add('hidden');
          previewWrapper.classList.remove('hidden');
        }

        // Set dropdowns if present
        if (found.category) {
          setDropdownValue('form-prod-category', found.category);
        }
        const resolvedUiStatus = found.ui_status || (found.is_preorder ? 'preorder' : (Number(found.stock) <= 0 ? 'habis' : 'ready'));
        setDropdownValue('form-prod-status', resolvedUiStatus);
      }
    } catch (err) {
      console.error('Error fetching product for edit:', err);
      showToast('Gagal memuat data produk', 'error');
    }
  }

  // Handle form submit
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const id = Number(document.getElementById('form-prod-id')?.value || 0);
    const name = document.getElementById('form-prod-name')?.value.trim();
    const category = document.getElementById('form-prod-category')?.value || 'Apparel';
    const status = document.getElementById('form-prod-status')?.value || 'ready';
    const price = parseRibuan(document.getElementById('form-prod-price')?.value || 0);
    const stock = parseRibuan(document.getElementById('form-prod-stock')?.value || 0);
    const image_path = imageUrlInput?.value.trim() || '';
    const description = document.getElementById('form-prod-desc')?.value.trim() || '';

    if (!name) {
      showToast('Nama produk wajib diisi', 'error');
      return;
    }

    const saveBtn = document.getElementById('btn-save-bottom');
    if (saveBtn) saveBtn.disabled = true;

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, name, category, status, price, stock, image_path, description })
      });

      if (res?.success) {
        showToast(id ? 'Produk berhasil diperbarui!' : 'Produk baru berhasil diterbitkan!', 'success');
        router.navigate('/admin/produk');
      } else {
        showToast(res?.message || 'Gagal menyimpan produk', 'error');
      }
    } catch (err) {
      showToast('Terjadi kesalahan jaringan', 'error');
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  });
}
