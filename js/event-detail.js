import { supabase } from './supabase-client.js';
import { toast, openModal, closeModal, confirm, fmt, fmtNum, categoryBadge, emptyState } from './ui.js';
import { navigate } from './router.js';

const app = () => document.getElementById('app');

export async function renderEventDetail(eventId) {
    app().innerHTML = `<div class="text-center py-8 text-gray-400">Loading event...</div>`;

    const [eventRes, pkgItemsRes, extraItemsRes, expensesRes] = await Promise.all([
        supabase.from('v_event_financials').select('*').eq('event_id', eventId).single(),
        loadPackageItems(eventId),
        supabase.from('event_items').select('*, products(name, unit_cost, category)').eq('event_id', eventId).order('id'),
        supabase.from('event_expenses').select('*').eq('event_id', eventId).order('created_at'),
    ]);

    if (eventRes.error) {
        app().innerHTML = `
            <div class="text-center py-20">
                <h2 class="text-2xl font-bold text-gray-400">Event not found</h2>
                <a href="#/events" class="text-brand-600 hover:underline mt-4 inline-block">Back to Events</a>
            </div>`;
        return;
    }

    const ev = eventRes.data;
    const pkgItems = pkgItemsRes || [];
    const extraItems = extraItemsRes.data || [];
    const expenses = expensesRes.data || [];

    const dateStr = ev.event_date
        ? new Date(ev.event_date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
        : 'No date set';

    const totalCosts = Number(ev.total_cogs) + Number(ev.total_expenses);
    const margin = Number(ev.revenue) > 0 ? (Number(ev.profit) / Number(ev.revenue) * 100) : 0;
    const flatMargin = Number(ev.flat_rate_revenue) > 0 ? (Number(ev.flat_rate_profit) / Number(ev.flat_rate_revenue) * 100) : 0;
    const profitColor = ev.profit > 0 ? 'text-green-700' : ev.profit < 0 ? 'text-red-600' : 'text-gray-600';
    const flatProfitColor = ev.flat_rate_profit > 0 ? 'text-green-700' : ev.flat_rate_profit < 0 ? 'text-red-600' : 'text-gray-600';
    const ppWins = Number(ev.profit) >= Number(ev.flat_rate_profit);
    const flatWins = Number(ev.flat_rate_profit) > Number(ev.profit);

    const STATUS_STYLES = {
        draft:     'bg-gray-100 text-gray-700',
        confirmed: 'bg-blue-100 text-blue-700',
        completed: 'bg-green-100 text-green-700',
        cancelled: 'bg-red-100 text-red-700',
    };

    app().innerHTML = `
        <!-- Header -->
        <div class="mb-6">
            <a href="#/events" class="text-sm text-brand-600 hover:text-brand-800 transition-colors mb-2 inline-block">&larr; Back to Events</a>
            <div class="flex items-start justify-between">
                <div>
                    <h1 class="text-2xl font-bold text-gray-900">${esc(ev.name)}</h1>
                    <div class="flex items-center gap-3 mt-1">
                        <span class="text-sm text-gray-500">${dateStr}</span>
                        ${ev.location ? `<span class="text-sm text-gray-400">· ${esc(ev.location)}</span>` : ''}
                        <span class="inline-block px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLES[ev.status] || STATUS_STYLES.draft}">${ev.status}</span>
                    </div>
                </div>
            </div>
        </div>

        <!-- Financial Summary Cards -->
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-4 mb-6">
            <div class="bg-white rounded-xl border border-gray-200 p-4">
                <p class="text-xs text-gray-500 mb-1">Total Costs</p>
                <p class="text-xl font-bold text-gray-900">${fmt(totalCosts)}</p>
                <p class="text-xs text-gray-400 mt-1">COGS + expenses</p>
            </div>
            <div class="bg-white rounded-xl border ${ppWins && !flatWins ? 'border-brand-300 ring-1 ring-brand-200' : 'border-gray-200'} p-4">
                <p class="text-xs text-gray-500 mb-1">Per Person Revenue</p>
                <p class="text-xl font-bold text-gray-900">${fmt(ev.revenue)}</p>
                <p class="text-xs text-gray-400 mt-1">${ev.attendees} x ${fmt(ev.charge_per_person)}</p>
            </div>
            <div class="bg-white rounded-xl border ${ppWins && !flatWins ? 'border-brand-300 ring-1 ring-brand-200' : 'border-gray-200'} p-4">
                <p class="text-xs text-gray-500 mb-1">Per Person Profit</p>
                <p class="text-xl font-bold ${profitColor}">${fmt(ev.profit)}</p>
                <p class="text-xs text-gray-400 mt-1">${margin.toFixed(1)}% margin</p>
            </div>
            <div class="bg-white rounded-xl border ${flatWins ? 'border-indigo-300 ring-1 ring-indigo-200' : 'border-gray-200'} p-4">
                <p class="text-xs text-gray-500 mb-1">Flat Rate Revenue</p>
                <p class="text-xl font-bold text-gray-900">${fmt(ev.flat_rate_revenue)}</p>
                <p class="text-xs text-gray-400 mt-1">fixed price</p>
            </div>
            <div class="bg-white rounded-xl border ${flatWins ? 'border-indigo-300 ring-1 ring-indigo-200' : 'border-gray-200'} p-4">
                <p class="text-xs text-gray-500 mb-1">Flat Rate Profit</p>
                <p class="text-xl font-bold ${flatProfitColor}">${fmt(ev.flat_rate_profit)}</p>
                <p class="text-xs text-gray-400 mt-1">${flatMargin.toFixed(1)}% margin</p>
            </div>
        </div>

        <!-- Attendees + Winner Badge -->
        <div class="flex items-center gap-4 mb-6">
            <div class="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-4">
                <div>
                    <p class="text-xs text-gray-500">Attendees</p>
                    <p class="text-xl font-bold text-gray-900">${ev.attendees}</p>
                </div>
                <button id="btn-record-attendance" class="px-3 py-1.5 text-xs rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-colors">Record Attendance</button>
            </div>
            ${Number(ev.profit) !== Number(ev.flat_rate_profit) ? `
            <div class="inline-block px-3 py-1.5 rounded-full text-sm font-medium ${flatWins ? 'bg-indigo-100 text-indigo-700' : 'bg-brand-100 text-brand-700'}">
                ${flatWins
                    ? `✦ Flat rate wins by ${fmt(Number(ev.flat_rate_profit) - Number(ev.profit))}`
                    : `✦ Per person wins by ${fmt(Number(ev.profit) - Number(ev.flat_rate_profit))}`}
            </div>` : ''}
        </div>

        <!-- Two-column layout -->
        <div class="grid lg:grid-cols-2 gap-6">
            <!-- Left: Cost Breakdown -->
            <div class="space-y-6">
                <!-- Package Items -->
                <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <div class="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                        <h2 class="font-semibold text-gray-900">Package Items</h2>
                        <span class="text-xs text-gray-500">${ev.package_id ? `COGS: ${fmt(ev.package_cogs)}` : 'No package'}</span>
                    </div>
                    <div class="px-5 py-3">
                        ${pkgItems.length === 0
                            ? '<p class="text-sm text-gray-400 italic py-2">No package assigned to this event.</p>'
                            : `<table class="w-full text-sm">
                                <thead>
                                    <tr class="text-xs text-gray-500">
                                        <th class="text-left py-2 font-medium">Item</th>
                                        <th class="text-right py-2 font-medium">Qty/Person</th>
                                        <th class="text-right py-2 font-medium">Total Qty</th>
                                        <th class="text-right py-2 font-medium">Cost</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-gray-50">
                                    ${pkgItems.map(it => {
                                        const totalQty = it.qty_per_person * ev.attendees;
                                        const cost = totalQty * (it.unit_cost || 0);
                                        return `
                                        <tr>
                                            <td class="py-2">${categoryBadge(it.category)} <span class="ml-1">${esc(it.name)}</span></td>
                                            <td class="py-2 text-right text-gray-500">${fmtNum(it.qty_per_person)}</td>
                                            <td class="py-2 text-right text-gray-500">${fmtNum(totalQty)}</td>
                                            <td class="py-2 text-right font-medium">${fmt(cost)}</td>
                                        </tr>`;
                                    }).join('')}
                                </tbody>
                            </table>`}
                    </div>
                </div>

                <!-- Extra Items -->
                <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <div class="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                        <h2 class="font-semibold text-gray-900">Extra Items</h2>
                        <div class="flex items-center gap-3">
                            <span class="text-xs text-gray-500">COGS: ${fmt(ev.extra_items_cogs)}</span>
                            <button id="btn-add-extra" class="px-2 py-1 text-xs rounded border border-brand-300 text-brand-600 hover:bg-brand-50 transition-colors">+ Add</button>
                        </div>
                    </div>
                    <div class="px-5 py-3">
                        ${extraItems.length === 0
                            ? '<p class="text-sm text-gray-400 italic py-2">No extra items beyond the package.</p>'
                            : `<table class="w-full text-sm">
                                <thead>
                                    <tr class="text-xs text-gray-500">
                                        <th class="text-left py-2 font-medium">Item</th>
                                        <th class="text-right py-2 font-medium">Quantity</th>
                                        <th class="text-right py-2 font-medium">Cost</th>
                                        <th class="text-right py-2 font-medium"></th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-gray-50">
                                    ${extraItems.map(it => {
                                        const cost = it.quantity * (it.products?.unit_cost || 0);
                                        return `
                                        <tr>
                                            <td class="py-2">${categoryBadge(it.products?.category)} <span class="ml-1">${esc(it.products?.name || '?')}</span></td>
                                            <td class="py-2 text-right text-gray-500">${fmtNum(it.quantity)}</td>
                                            <td class="py-2 text-right font-medium">${fmt(cost)}</td>
                                            <td class="py-2 text-right">
                                                <button data-del-extra="${it.id}" class="text-red-400 hover:text-red-600 transition-colors text-xs">Remove</button>
                                            </td>
                                        </tr>`;
                                    }).join('')}
                                </tbody>
                            </table>`}
                    </div>
                </div>
            </div>

            <!-- Right: Expenses & Pricing -->
            <div class="space-y-6">
                <!-- Expenses -->
                <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <div class="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                        <h2 class="font-semibold text-gray-900">Expenses</h2>
                        <div class="flex items-center gap-3">
                            <span class="text-xs text-gray-500">Total: ${fmt(Number(ev.booth_fee) + Number(ev.other_expenses))}</span>
                            <button id="btn-add-expense" class="px-2 py-1 text-xs rounded border border-brand-300 text-brand-600 hover:bg-brand-50 transition-colors">+ Add</button>
                        </div>
                    </div>
                    <div class="px-5 py-3">
                        <div class="flex items-center justify-between py-2 text-sm border-b border-gray-50">
                            <span class="text-gray-700 font-medium">Booth Fee</span>
                            <span class="font-medium">${fmt(ev.booth_fee)}</span>
                        </div>
                        ${expenses.length === 0
                            ? '<p class="text-sm text-gray-400 italic py-2">No other expenses.</p>'
                            : expenses.map(ex => `
                                <div class="flex items-center justify-between py-2 text-sm">
                                    <span class="text-gray-700">${esc(ex.description)}</span>
                                    <div class="flex items-center gap-2">
                                        <span class="font-medium">${fmt(ex.amount)}</span>
                                        <button data-del-expense="${ex.id}" class="text-red-400 hover:text-red-600 transition-colors text-xs">Remove</button>
                                    </div>
                                </div>
                            `).join('')}
                    </div>
                </div>

                <!-- Pricing Calculator -->
                <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <div class="px-5 py-4 border-b border-gray-100">
                        <h2 class="font-semibold text-gray-900">Pricing Calculator</h2>
                    </div>
                    <div class="px-5 py-4 space-y-4">
                        <div>
                            <label class="block text-xs text-gray-500 mb-1">Target Margin (%)</label>
                            <input type="number" id="calc-margin" min="0" max="99" value="30"
                                class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
                        </div>
                        <div>
                            <label class="block text-xs text-gray-500 mb-1">Expected Attendees</label>
                            <input type="number" id="calc-attendees" min="1" value="${ev.attendees || 10}"
                                class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
                        </div>
                        <div id="calc-result" class="p-3 bg-brand-50 rounded-lg">
                            <p class="text-sm text-brand-700">Calculating...</p>
                        </div>
                    </div>
                </div>

                <!-- P&L Comparison -->
                <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <div class="px-5 py-4 border-b border-gray-100">
                        <h2 class="font-semibold text-gray-900">P&L Comparison</h2>
                    </div>
                    <div class="px-5 py-3 text-sm">
                        <!-- Header row -->
                        <div class="grid grid-cols-3 gap-2 pb-2 mb-2 border-b border-gray-200">
                            <span class="text-gray-500 font-medium"></span>
                            <span class="text-right font-medium text-brand-700 text-xs">Per Person</span>
                            <span class="text-right font-medium text-indigo-700 text-xs">Flat Rate</span>
                        </div>
                        <div class="space-y-2">
                            <div class="grid grid-cols-3 gap-2">
                                <span class="text-gray-600">Revenue</span>
                                <span class="text-right font-medium">${fmt(ev.revenue)}</span>
                                <span class="text-right font-medium">${fmt(ev.flat_rate_revenue)}</span>
                            </div>
                            <div class="grid grid-cols-3 gap-2 text-gray-500 pl-4">
                                <span>Pkg COGS</span>
                                <span class="text-right">-${fmt(ev.package_cogs)}</span>
                                <span class="text-right">-${fmt(ev.package_cogs)}</span>
                            </div>
                            <div class="grid grid-cols-3 gap-2 text-gray-500 pl-4">
                                <span>Extra COGS</span>
                                <span class="text-right">-${fmt(ev.extra_items_cogs)}</span>
                                <span class="text-right">-${fmt(ev.extra_items_cogs)}</span>
                            </div>
                            <div class="grid grid-cols-3 gap-2 text-gray-500 pl-4">
                                <span>Booth Fee</span>
                                <span class="text-right">-${fmt(ev.booth_fee)}</span>
                                <span class="text-right">-${fmt(ev.booth_fee)}</span>
                            </div>
                            <div class="grid grid-cols-3 gap-2 text-gray-500 pl-4">
                                <span>Other Exp.</span>
                                <span class="text-right">-${fmt(ev.other_expenses)}</span>
                                <span class="text-right">-${fmt(ev.other_expenses)}</span>
                            </div>
                            <div class="grid grid-cols-3 gap-2 pt-2 border-t border-gray-200 font-semibold">
                                <span>Net Profit</span>
                                <span class="text-right ${profitColor}">${fmt(ev.profit)}</span>
                                <span class="text-right ${flatProfitColor}">${fmt(ev.flat_rate_profit)}</span>
                            </div>
                            <div class="grid grid-cols-3 gap-2 text-xs">
                                <span class="text-gray-400">Margin</span>
                                <span class="text-right text-gray-400">${margin.toFixed(1)}%</span>
                                <span class="text-right text-gray-400">${flatMargin.toFixed(1)}%</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>`;

    // ── Bind: Record Attendance ──
    document.getElementById('btn-record-attendance').addEventListener('click', () => showAttendanceForm(eventId, ev));

    // ── Bind: Add Extra Item ──
    document.getElementById('btn-add-extra').addEventListener('click', () => showAddExtraItem(eventId));

    // ── Bind: Delete Extra Items ──
    document.querySelectorAll('[data-del-extra]').forEach(btn =>
        btn.addEventListener('click', async () => {
            const { error } = await supabase.from('event_items').delete().eq('id', btn.dataset.delExtra);
            if (error) { toast(error.message, 'error'); return; }
            toast('Item removed', 'success');
            renderEventDetail(eventId);
        }));

    // ── Bind: Add Expense ──
    document.getElementById('btn-add-expense').addEventListener('click', () => showAddExpense(eventId));

    // ── Bind: Delete Expenses ──
    document.querySelectorAll('[data-del-expense]').forEach(btn =>
        btn.addEventListener('click', async () => {
            const { error } = await supabase.from('event_expenses').delete().eq('id', btn.dataset.delExpense);
            if (error) { toast(error.message, 'error'); return; }
            toast('Expense removed', 'success');
            renderEventDetail(eventId);
        }));

    // ── Pricing Calculator ──
    const calcMargin = document.getElementById('calc-margin');
    const calcAttendees = document.getElementById('calc-attendees');
    const calcResult = document.getElementById('calc-result');

    function updateCalc() {
        const targetMargin = Number(calcMargin.value) / 100;
        const expectedAttendees = Number(calcAttendees.value) || 1;

        // Cost per person from package
        const packageCostPerPerson = pkgItems.reduce((sum, it) => sum + (it.qty_per_person * (it.unit_cost || 0)), 0);
        // Fixed costs = booth_fee + other expenses + extra items cost
        const fixedCosts = Number(ev.booth_fee) + Number(ev.other_expenses) + Number(ev.extra_items_cogs);
        // Fixed cost per person
        const fixedPerPerson = fixedCosts / expectedAttendees;
        // Total cost per person
        const totalCostPerPerson = packageCostPerPerson + fixedPerPerson;
        // Suggested price for target margin
        const suggestedPrice = targetMargin < 1 ? totalCostPerPerson / (1 - targetMargin) : totalCostPerPerson * 2;

        // Total cost for all attendees
        const totalEventCost = (packageCostPerPerson * expectedAttendees) + fixedCosts;
        // Suggested flat rate for target margin
        const suggestedFlat = targetMargin < 1 ? totalEventCost / (1 - targetMargin) : totalEventCost * 2;

        calcResult.innerHTML = `
            <div class="space-y-1 text-sm">
                <div class="flex justify-between">
                    <span class="text-brand-600">Material cost/person</span>
                    <span class="font-medium text-brand-800">${fmt(packageCostPerPerson)}</span>
                </div>
                <div class="flex justify-between">
                    <span class="text-brand-600">Fixed costs/person</span>
                    <span class="font-medium text-brand-800">${fmt(fixedPerPerson)}</span>
                </div>
                <div class="flex justify-between">
                    <span class="text-brand-600">Total cost/person</span>
                    <span class="font-medium text-brand-800">${fmt(totalCostPerPerson)}</span>
                </div>
                <div class="flex justify-between">
                    <span class="text-brand-600">Total event cost</span>
                    <span class="font-medium text-brand-800">${fmt(totalEventCost)}</span>
                </div>
                <div class="pt-2 border-t border-brand-200 space-y-1">
                    <div class="flex justify-between font-semibold">
                        <span class="text-brand-700">Suggested /person</span>
                        <span class="text-brand-900">${fmt(suggestedPrice)}</span>
                    </div>
                    <div class="flex justify-between font-semibold">
                        <span class="text-indigo-700">Suggested flat rate</span>
                        <span class="text-indigo-900">${fmt(suggestedFlat)}</span>
                    </div>
                </div>
            </div>`;
    }

    calcMargin.addEventListener('input', updateCalc);
    calcAttendees.addEventListener('input', updateCalc);
    updateCalc();
}

// ── Load package items for this event's package ──

async function loadPackageItems(eventId) {
    const { data: ev } = await supabase.from('events').select('package_id').eq('id', eventId).single();
    if (!ev?.package_id) return [];

    const { data } = await supabase
        .from('package_items')
        .select('*, products(name, unit_cost, category)')
        .eq('package_id', ev.package_id)
        .order('id');

    return (data || []).map(it => ({
        ...it,
        name: it.products?.name || '?',
        unit_cost: it.products?.unit_cost || 0,
        category: it.products?.category || 'other',
    }));
}

// ── Record Attendance Modal ──

function showAttendanceForm(eventId, ev) {
    openModal('Record Attendance', `
        <form id="attendance-form" class="space-y-4">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Number of Attendees</label>
                <input name="attendees" type="number" min="0" required value="${ev.attendees || ''}" placeholder="e.g. 12"
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Charge per Person ($)</label>
                <input name="charge" type="number" step="0.01" min="0" required value="${ev.charge_per_person || ''}"
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
            </div>
            <div class="flex items-center gap-2">
                <input type="checkbox" name="allow_negative" id="allow-neg" class="rounded border-gray-300 text-brand-600 focus:ring-brand-500" />
                <label for="allow-neg" class="text-sm text-gray-600">Allow negative inventory</label>
            </div>
            <div id="attendance-errors"></div>
            <div class="flex justify-end gap-3 pt-2">
                <button type="button" id="form-cancel" class="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" class="px-4 py-2 text-sm rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-colors">Save & Consume Inventory</button>
            </div>
        </form>
    `);

    document.getElementById('form-cancel').addEventListener('click', closeModal);
    document.getElementById('attendance-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const attendees = Number(fd.get('attendees'));
        const charge = Number(fd.get('charge'));
        const allowNeg = !!fd.get('allow_negative');

        const { data, error } = await supabase.rpc('fn_record_attendance', {
            p_event_id: eventId,
            p_attendees: attendees,
            p_charge: charge,
            p_allow_negative: allowNeg,
        });

        if (error) { toast(error.message, 'error'); return; }

        if (data && !data.success) {
            const errDiv = document.getElementById('attendance-errors');
            if (data.shortages) {
                errDiv.innerHTML = `
                    <div class="p-3 bg-red-50 rounded-lg border border-red-200">
                        <p class="text-sm font-medium text-red-800 mb-2">Insufficient inventory:</p>
                        <ul class="text-xs text-red-700 space-y-1">
                            ${data.shortages.map(s => `<li>${esc(s.product)}: need ${fmtNum(s.required)}, have ${fmtNum(s.on_hand)}</li>`).join('')}
                        </ul>
                        <p class="text-xs text-red-600 mt-2">Check "Allow negative inventory" to proceed anyway.</p>
                    </div>`;
            } else {
                toast(data.error || 'Failed to record attendance', 'error');
            }
            return;
        }

        toast('Attendance recorded and inventory consumed', 'success');
        closeModal();
        renderEventDetail(eventId);
    });
}

// ── Add Extra Item Modal ──

async function showAddExtraItem(eventId) {
    const { data: products } = await supabase.from('products').select('id, name, unit_cost, category').order('name');

    if (!products?.length) {
        toast('Add products in Inventory first', 'warning');
        return;
    }

    openModal('Add Extra Item', `
        <form id="extra-form" class="space-y-4">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Product</label>
                <select name="product_id" required
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none">
                    <option value="">Select product...</option>
                    ${products.map(p => `<option value="${p.id}">${esc(p.name)} (${fmt(p.unit_cost)})</option>`).join('')}
                </select>
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Quantity</label>
                <input name="quantity" type="number" step="0.01" min="0.01" required value="1"
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
            </div>
            <div class="flex justify-end gap-3 pt-2">
                <button type="button" id="form-cancel" class="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" class="px-4 py-2 text-sm rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-colors">Add Item</button>
            </div>
        </form>
    `);

    document.getElementById('form-cancel').addEventListener('click', closeModal);
    document.getElementById('extra-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const { error } = await supabase.from('event_items').upsert({
            event_id: eventId,
            product_id: fd.get('product_id'),
            quantity: Number(fd.get('quantity')),
        }, { onConflict: 'event_id,product_id' });

        if (error) { toast(error.message, 'error'); return; }
        toast('Extra item added', 'success');
        closeModal();
        renderEventDetail(eventId);
    });
}

// ── Add Expense Modal ──

function showAddExpense(eventId) {
    openModal('Add Expense', `
        <form id="expense-form" class="space-y-4">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <input name="description" type="text" required placeholder="e.g. Tablecloth rental"
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Amount ($)</label>
                <input name="amount" type="number" step="0.01" min="0.01" required
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
            </div>
            <div class="flex justify-end gap-3 pt-2">
                <button type="button" id="form-cancel" class="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" class="px-4 py-2 text-sm rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-colors">Add Expense</button>
            </div>
        </form>
    `);

    document.getElementById('form-cancel').addEventListener('click', closeModal);
    document.getElementById('expense-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const { error } = await supabase.from('event_expenses').insert({
            event_id: eventId,
            description: fd.get('description'),
            amount: Number(fd.get('amount')),
        });

        if (error) { toast(error.message, 'error'); return; }
        toast('Expense added', 'success');
        closeModal();
        renderEventDetail(eventId);
    });
}

// ── HTML escaping ──
function esc(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}
