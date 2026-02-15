import { supabase } from './supabase-client.js';
import { toast, openModal, closeModal, confirm, fmt, fmtNum, categoryBadge, emptyState } from './ui.js';

const CATEGORIES = ['charm', 'chain', 'clasp', 'bead', 'tool', 'packaging', 'slime', 'hat', 'other'];

const app = () => document.getElementById('app');

export function renderInventory() {
    app().innerHTML = `
        <div class="flex items-center justify-between mb-6">
            <div>
                <h1 class="text-2xl font-bold text-gray-900">Inventory</h1>
                <p class="text-sm text-gray-500 mt-1">Manage products and stock levels</p>
            </div>
            <div class="flex gap-2">
                <button id="btn-add-purchase" class="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">
                    + Add Purchase
                </button>
                <button id="btn-add-product" class="px-4 py-2 text-sm rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-colors">
                    + New Product
                </button>
            </div>
        </div>

        <!-- Filters -->
        <div class="flex gap-3 mb-4">
            <input type="text" id="inv-search" placeholder="Search products..."
                class="flex-1 max-w-xs px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
            <select id="inv-category-filter"
                class="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none">
                <option value="">All Categories</option>
                ${CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('')}
            </select>
        </div>

        <!-- Table -->
        <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div id="inv-table-container">
                <div class="p-8 text-center text-gray-400">Loading...</div>
            </div>
        </div>`;

    document.getElementById('btn-add-product').addEventListener('click', showProductForm);
    document.getElementById('btn-add-purchase').addEventListener('click', showPurchaseForm);
    document.getElementById('inv-search').addEventListener('input', loadTable);
    document.getElementById('inv-category-filter').addEventListener('change', loadTable);

    loadTable();
}

async function loadTable() {
    const search = document.getElementById('inv-search')?.value?.toLowerCase() || '';
    const catFilter = document.getElementById('inv-category-filter')?.value || '';

    const { data, error } = await supabase
        .from('v_inventory_on_hand')
        .select('*')
        .order('name');

    if (error) { toast(error.message, 'error'); return; }

    let rows = data || [];
    if (search) rows = rows.filter(r => r.name.toLowerCase().includes(search));
    if (catFilter) rows = rows.filter(r => r.category === catFilter);

    const container = document.getElementById('inv-table-container');
    if (!container) return;

    if (rows.length === 0) {
        container.innerHTML = emptyState('No products found. Add your first product to get started.');
        return;
    }

    container.innerHTML = `
        <table class="w-full text-sm">
            <thead>
                <tr class="border-b border-gray-200 bg-gray-50">
                    <th class="text-left px-4 py-3 font-medium text-gray-600">Product</th>
                    <th class="text-left px-4 py-3 font-medium text-gray-600">Category</th>
                    <th class="text-right px-4 py-3 font-medium text-gray-600">Unit Cost</th>
                    <th class="text-right px-4 py-3 font-medium text-gray-600">Sell Price</th>
                    <th class="text-right px-4 py-3 font-medium text-gray-600">In Stock</th>
                    <th class="text-right px-4 py-3 font-medium text-gray-600">Actions</th>
                </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
                ${rows.map(r => `
                    <tr class="hover:bg-gray-50 transition-colors">
                        <td class="px-4 py-3 font-medium text-gray-900">${esc(r.name)}</td>
                        <td class="px-4 py-3">${categoryBadge(r.category)}</td>
                        <td class="px-4 py-3 text-right text-gray-600">${fmt(r.unit_cost)}</td>
                        <td class="px-4 py-3 text-right text-gray-600">${r.sell_price ? fmt(r.sell_price) : '<span class="text-gray-300">--</span>'}</td>
                        <td class="px-4 py-3 text-right">
                            <span class="${Number(r.qty_on_hand) <= 0 ? 'text-red-600 font-semibold' : Number(r.qty_on_hand) < 10 ? 'text-yellow-600 font-semibold' : 'text-gray-900'}">
                                ${fmtNum(r.qty_on_hand)}
                            </span>
                        </td>
                        <td class="px-4 py-3 text-right">
                            <div class="flex justify-end gap-1">
                                <button data-adjust="${r.id}" class="px-2 py-1 text-xs rounded border border-gray-300 text-gray-600 hover:bg-gray-100 transition-colors" title="Adjust stock">
                                    +/-
                                </button>
                                <button data-edit="${r.id}" class="px-2 py-1 text-xs rounded border border-gray-300 text-gray-600 hover:bg-gray-100 transition-colors">
                                    Edit
                                </button>
                                <button data-delete="${r.id}" class="px-2 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50 transition-colors">
                                    Del
                                </button>
                            </div>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>`;

    // Bind action buttons
    container.querySelectorAll('[data-edit]').forEach(btn =>
        btn.addEventListener('click', () => showProductForm(btn.dataset.edit)));
    container.querySelectorAll('[data-delete]').forEach(btn =>
        btn.addEventListener('click', () => deleteProduct(btn.dataset.delete)));
    container.querySelectorAll('[data-adjust]').forEach(btn =>
        btn.addEventListener('click', () => showAdjustForm(btn.dataset.adjust)));
}

// ── Product Form (Add / Edit) ──

async function showProductForm(editId) {
    let product = null;
    if (editId && typeof editId === 'string') {
        const { data } = await supabase.from('products').select('*').eq('id', editId).single();
        product = data;
    }

    const isEdit = !!product;
    openModal(isEdit ? 'Edit Product' : 'New Product', `
        <form id="product-form" class="space-y-4">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Name</label>
                <input name="name" type="text" required value="${esc(product?.name || '')}"
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <select name="category" required
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none">
                    ${CATEGORIES.map(c => `<option value="${c}" ${product?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
                </select>
            </div>
            <div class="grid grid-cols-2 gap-4">
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Unit Cost ($)</label>
                    <input name="unit_cost" type="number" step="0.01" min="0" required value="${product?.unit_cost ?? '0'}"
                        class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Sell Price ($)</label>
                    <input name="sell_price" type="number" step="0.01" min="0" value="${product?.sell_price ?? ''}" placeholder="Optional"
                        class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
                </div>
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea name="notes" rows="2"
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none">${esc(product?.notes || '')}</textarea>
            </div>
            <div class="flex justify-end gap-3 pt-2">
                <button type="button" id="form-cancel" class="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" class="px-4 py-2 text-sm rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-colors">${isEdit ? 'Save Changes' : 'Add Product'}</button>
            </div>
        </form>
    `);

    document.getElementById('form-cancel').addEventListener('click', closeModal);
    document.getElementById('product-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = {
            name: fd.get('name'),
            category: fd.get('category'),
            unit_cost: Number(fd.get('unit_cost')),
            sell_price: fd.get('sell_price') ? Number(fd.get('sell_price')) : null,
            notes: fd.get('notes') || null,
        };

        let error;
        if (isEdit) {
            ({ error } = await supabase.from('products').update(payload).eq('id', product.id));
        } else {
            ({ error } = await supabase.from('products').insert(payload));
        }

        if (error) { toast(error.message, 'error'); return; }
        toast(isEdit ? 'Product updated' : 'Product added', 'success');
        closeModal();
        loadTable();
    });
}

// ── Delete Product ──

async function deleteProduct(id) {
    const ok = await confirm('Delete this product? This will also delete all related inventory transactions.');
    if (!ok) return;

    const { error } = await supabase.from('products').delete().eq('id', id);
    if (error) {
        toast('Cannot delete: ' + error.message, 'error');
        return;
    }
    toast('Product deleted', 'success');
    loadTable();
}

// ── Stock Adjustment Form ──

async function showAdjustForm(productId) {
    const { data: product } = await supabase.from('v_inventory_on_hand').select('*').eq('id', productId).single();
    if (!product) { toast('Product not found', 'error'); return; }

    openModal('Adjust Stock: ' + product.name, `
        <div class="mb-4 p-3 bg-gray-50 rounded-lg">
            <span class="text-sm text-gray-500">Current stock:</span>
            <span class="ml-2 font-semibold text-lg">${fmtNum(product.qty_on_hand)}</span>
        </div>
        <form id="adjust-form" class="space-y-4">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Adjustment (+/-)</label>
                <input name="qty" type="number" step="0.01" required placeholder="e.g. 10 or -5"
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Note (optional)</label>
                <input name="note" type="text" placeholder="Reason for adjustment"
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
            </div>
            <div class="flex justify-end gap-3 pt-2">
                <button type="button" id="form-cancel" class="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" class="px-4 py-2 text-sm rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-colors">Apply</button>
            </div>
        </form>
    `);

    document.getElementById('form-cancel').addEventListener('click', closeModal);
    document.getElementById('adjust-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const qty = Number(fd.get('qty'));
        if (qty === 0) { toast('Enter a non-zero quantity', 'warning'); return; }

        const { error } = await supabase.from('inventory_transactions').insert({
            product_id: productId,
            txn_type: 'adjustment',
            qty_delta: qty,
            note: fd.get('note') || null,
        });

        if (error) { toast(error.message, 'error'); return; }
        toast(`Stock adjusted by ${qty > 0 ? '+' : ''}${qty}`, 'success');
        closeModal();
        loadTable();
    });
}

// ── Add Purchase Form ──

async function showPurchaseForm() {
    const { data: products } = await supabase.from('products').select('id, name, unit_cost').order('name');

    if (!products?.length) {
        toast('Add a product first before recording a purchase', 'warning');
        return;
    }

    openModal('Record Purchase', `
        <form id="purchase-form" class="space-y-4">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Product</label>
                <select name="product_id" required id="purchase-product"
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none">
                    <option value="">Select a product...</option>
                    ${products.map(p => `<option value="${p.id}" data-cost="${p.unit_cost}">${esc(p.name)}</option>`).join('')}
                </select>
            </div>
            <div class="grid grid-cols-2 gap-4">
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Quantity</label>
                    <input name="qty" type="number" step="0.01" min="0.01" required
                        class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Unit Cost ($)</label>
                    <input name="unit_cost" id="purchase-cost" type="number" step="0.01" min="0" required
                        class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
                </div>
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Note (optional)</label>
                <input name="note" type="text" placeholder="e.g. Amazon order #123"
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
            </div>
            <div class="flex justify-end gap-3 pt-2">
                <button type="button" id="form-cancel" class="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" class="px-4 py-2 text-sm rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-colors">Record Purchase</button>
            </div>
        </form>
    `);

    // Auto-fill unit cost when product is selected
    document.getElementById('purchase-product').addEventListener('change', (e) => {
        const opt = e.target.selectedOptions[0];
        if (opt?.dataset.cost) {
            document.getElementById('purchase-cost').value = opt.dataset.cost;
        }
    });

    document.getElementById('form-cancel').addEventListener('click', closeModal);
    document.getElementById('purchase-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);

        const { error } = await supabase.from('inventory_transactions').insert({
            product_id: fd.get('product_id'),
            txn_type: 'purchase',
            qty_delta: Number(fd.get('qty')),
            unit_cost: Number(fd.get('unit_cost')),
            note: fd.get('note') || null,
        });

        if (error) { toast(error.message, 'error'); return; }
        toast('Purchase recorded', 'success');
        closeModal();
        loadTable();
    });
}

// ── HTML escaping ──
function esc(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}
