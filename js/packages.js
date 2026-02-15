import { supabase } from './supabase-client.js';
import { toast, openModal, closeModal, confirm, fmt, fmtNum, categoryBadge, emptyState } from './ui.js';

const app = () => document.getElementById('app');

export function renderPackages() {
    app().innerHTML = `
        <div class="flex items-center justify-between mb-6">
            <div>
                <h1 class="text-2xl font-bold text-gray-900">Packages</h1>
                <p class="text-sm text-gray-500 mt-1">Create templates for event types</p>
            </div>
            <button id="btn-add-package" class="px-4 py-2 text-sm rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-colors">
                + New Package
            </button>
        </div>
        <div id="packages-container">
            <div class="text-center py-8 text-gray-400">Loading...</div>
        </div>`;

    document.getElementById('btn-add-package').addEventListener('click', () => showPackageForm());
    loadPackages();
}

async function loadPackages() {
    // Fetch packages with their items (and product info)
    const { data: packages, error } = await supabase
        .from('packages')
        .select('*, package_items(*, products(name, unit_cost, category))')
        .order('name');

    if (error) { toast(error.message, 'error'); return; }

    const container = document.getElementById('packages-container');
    if (!container) return;

    if (!packages?.length) {
        container.innerHTML = emptyState('No packages yet. Create your first package template.', 'package');
        return;
    }

    container.innerHTML = `
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            ${packages.map(pkg => {
                const items = pkg.package_items || [];
                const costPerPerson = items.reduce((sum, it) => sum + (it.qty_per_person * (it.products?.unit_cost || 0)), 0);
                return `
                <div class="bg-white rounded-xl border border-gray-200 overflow-hidden hover:shadow-md transition-shadow">
                    <div class="px-5 py-4 border-b border-gray-100">
                        <div class="flex items-start justify-between">
                            <div>
                                <h3 class="font-semibold text-gray-900">${esc(pkg.name)}</h3>
                                ${pkg.description ? `<p class="text-xs text-gray-500 mt-1">${esc(pkg.description)}</p>` : ''}
                            </div>
                            <div class="flex gap-1">
                                <button data-edit="${pkg.id}" class="px-2 py-1 text-xs rounded border border-gray-300 text-gray-600 hover:bg-gray-100 transition-colors">Edit</button>
                                <button data-delete="${pkg.id}" class="px-2 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50 transition-colors">Del</button>
                            </div>
                        </div>
                    </div>
                    <div class="px-5 py-3">
                        ${items.length === 0 ? '<p class="text-xs text-gray-400 italic">No items added yet</p>' : `
                            <ul class="space-y-1.5">
                                ${items.map(it => `
                                    <li class="flex items-center justify-between text-xs">
                                        <span class="text-gray-700">
                                            ${categoryBadge(it.products?.category)}
                                            <span class="ml-1">${esc(it.products?.name || '?')}</span>
                                        </span>
                                        <span class="text-gray-500">${fmtNum(it.qty_per_person)}/person</span>
                                    </li>
                                `).join('')}
                            </ul>
                        `}
                    </div>
                    <div class="px-5 py-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
                        <span class="text-xs text-gray-500">${items.length} item${items.length !== 1 ? 's' : ''}</span>
                        <span class="text-sm font-semibold text-brand-700">${fmt(costPerPerson)} / person</span>
                    </div>
                    <div class="px-5 py-3 border-t border-gray-100">
                        <button data-manage="${pkg.id}" class="w-full text-center text-xs text-brand-600 hover:text-brand-800 font-medium transition-colors">
                            Manage Items
                        </button>
                    </div>
                </div>`;
            }).join('')}
        </div>`;

    container.querySelectorAll('[data-edit]').forEach(btn =>
        btn.addEventListener('click', () => showPackageForm(btn.dataset.edit)));
    container.querySelectorAll('[data-delete]').forEach(btn =>
        btn.addEventListener('click', () => deletePackage(btn.dataset.delete)));
    container.querySelectorAll('[data-manage]').forEach(btn =>
        btn.addEventListener('click', () => showManageItems(btn.dataset.manage)));
}

// ── Package Form (Add / Edit) ──

async function showPackageForm(editId) {
    let pkg = null;
    if (editId) {
        const { data } = await supabase.from('packages').select('*').eq('id', editId).single();
        pkg = data;
    }

    const isEdit = !!pkg;
    openModal(isEdit ? 'Edit Package' : 'New Package', `
        <form id="pkg-form" class="space-y-4">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Name</label>
                <input name="name" type="text" required value="${esc(pkg?.name || '')}" placeholder="e.g. Bracelet Bar"
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea name="description" rows="2" placeholder="Optional description"
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none">${esc(pkg?.description || '')}</textarea>
            </div>
            <div class="flex justify-end gap-3 pt-2">
                <button type="button" id="form-cancel" class="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" class="px-4 py-2 text-sm rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-colors">${isEdit ? 'Save' : 'Create Package'}</button>
            </div>
        </form>
    `);

    document.getElementById('form-cancel').addEventListener('click', closeModal);
    document.getElementById('pkg-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = {
            name: fd.get('name'),
            description: fd.get('description') || null,
        };

        let error;
        if (isEdit) {
            ({ error } = await supabase.from('packages').update(payload).eq('id', pkg.id));
        } else {
            ({ error } = await supabase.from('packages').insert(payload));
        }

        if (error) { toast(error.message, 'error'); return; }
        toast(isEdit ? 'Package updated' : 'Package created', 'success');
        closeModal();
        loadPackages();
    });
}

// ── Delete Package ──

async function deletePackage(id) {
    const ok = await confirm('Delete this package? Events using it will be unlinked.');
    if (!ok) return;

    const { error } = await supabase.from('packages').delete().eq('id', id);
    if (error) { toast(error.message, 'error'); return; }
    toast('Package deleted', 'success');
    loadPackages();
}

// ── Manage Items Modal ──

async function showManageItems(packageId) {
    const [{ data: pkg }, { data: items }, { data: products }] = await Promise.all([
        supabase.from('packages').select('name').eq('id', packageId).single(),
        supabase.from('package_items').select('*, products(name, unit_cost, category)').eq('package_id', packageId).order('id'),
        supabase.from('products').select('id, name, unit_cost, category').order('name'),
    ]);

    const currentProductIds = new Set((items || []).map(i => i.product_id));
    const availableProducts = (products || []).filter(p => !currentProductIds.has(p.id));

    const costPerPerson = (items || []).reduce((sum, it) => sum + (it.qty_per_person * (it.products?.unit_cost || 0)), 0);

    openModal('Manage Items: ' + (pkg?.name || ''), `
        <div id="items-list" class="space-y-2 mb-4">
            ${(items || []).length === 0 ? '<p class="text-sm text-gray-400 italic">No items in this package yet.</p>' : ''}
            ${(items || []).map(it => `
                <div class="flex items-center justify-between p-3 bg-gray-50 rounded-lg" data-item-id="${it.id}">
                    <div class="flex items-center gap-2">
                        ${categoryBadge(it.products?.category)}
                        <span class="text-sm font-medium">${esc(it.products?.name || '?')}</span>
                        <span class="text-xs text-gray-400">(${fmt(it.products?.unit_cost || 0)}/ea)</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <label class="text-xs text-gray-500">Qty/person:</label>
                        <input type="number" step="0.01" min="0.01" value="${it.qty_per_person}"
                            data-update-item="${it.id}"
                            class="w-20 px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
                        <button data-remove-item="${it.id}" class="p-1 text-red-400 hover:text-red-600 transition-colors">
                            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                </div>
            `).join('')}
        </div>

        <div class="p-3 bg-brand-50 rounded-lg mb-4 text-right">
            <span class="text-sm text-brand-700 font-medium">Cost per person: ${fmt(costPerPerson)}</span>
        </div>

        ${availableProducts.length > 0 ? `
        <div class="border-t border-gray-200 pt-4">
            <p class="text-sm font-medium text-gray-700 mb-2">Add Item</p>
            <div class="flex gap-2">
                <select id="add-item-product" class="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none">
                    <option value="">Select product...</option>
                    ${availableProducts.map(p => `<option value="${p.id}">${esc(p.name)} (${fmt(p.unit_cost)})</option>`).join('')}
                </select>
                <input id="add-item-qty" type="number" step="0.01" min="0.01" value="1" placeholder="Qty"
                    class="w-20 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
                <button id="btn-add-item" class="px-4 py-2 text-sm rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-colors">Add</button>
            </div>
        </div>` : '<p class="text-xs text-gray-400 italic border-t border-gray-200 pt-4">All products are already in this package.</p>'}
    `, { wide: true });

    // ── Bind: Update qty ──
    document.querySelectorAll('[data-update-item]').forEach(input => {
        input.addEventListener('change', async () => {
            const { error } = await supabase.from('package_items')
                .update({ qty_per_person: Number(input.value) })
                .eq('id', input.dataset.updateItem);
            if (error) { toast(error.message, 'error'); return; }
            toast('Quantity updated', 'success');
            showManageItems(packageId); // Refresh to update cost
        });
    });

    // ── Bind: Remove item ──
    document.querySelectorAll('[data-remove-item]').forEach(btn => {
        btn.addEventListener('click', async () => {
            const { error } = await supabase.from('package_items').delete().eq('id', btn.dataset.removeItem);
            if (error) { toast(error.message, 'error'); return; }
            toast('Item removed', 'success');
            showManageItems(packageId);
        });
    });

    // ── Bind: Add item ──
    document.getElementById('btn-add-item')?.addEventListener('click', async () => {
        const productId = document.getElementById('add-item-product').value;
        const qty = Number(document.getElementById('add-item-qty').value);
        if (!productId) { toast('Select a product', 'warning'); return; }
        if (!qty || qty <= 0) { toast('Enter a valid quantity', 'warning'); return; }

        const { error } = await supabase.from('package_items').insert({
            package_id: packageId,
            product_id: productId,
            qty_per_person: qty,
        });

        if (error) { toast(error.message, 'error'); return; }
        toast('Item added', 'success');
        showManageItems(packageId);
        loadPackages(); // Update cards in background
    });
}

// ── HTML escaping ──
function esc(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}
