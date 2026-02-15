import { supabase } from './supabase-client.js';
import { toast, openModal, closeModal, confirm, fmt, fmtNum, emptyState } from './ui.js';
import { navigate } from './router.js';

const app = () => document.getElementById('app');

const STATUS_STYLES = {
    draft:     'bg-gray-100 text-gray-700',
    confirmed: 'bg-blue-100 text-blue-700',
    completed: 'bg-green-100 text-green-700',
    cancelled: 'bg-red-100 text-red-700',
};

export function renderEvents() {
    app().innerHTML = `
        <div class="flex items-center justify-between mb-6">
            <div>
                <h1 class="text-2xl font-bold text-gray-900">Events</h1>
                <p class="text-sm text-gray-500 mt-1">Track shows, markets, and parties</p>
            </div>
            <button id="btn-add-event" class="px-4 py-2 text-sm rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-colors">
                + New Event
            </button>
        </div>

        <!-- Filters -->
        <div class="flex gap-3 mb-4">
            <input type="text" id="event-search" placeholder="Search events..."
                class="flex-1 max-w-xs px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
            <select id="event-status-filter"
                class="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none">
                <option value="">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="confirmed">Confirmed</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
            </select>
        </div>

        <div id="events-container">
            <div class="text-center py-8 text-gray-400">Loading...</div>
        </div>`;

    document.getElementById('btn-add-event').addEventListener('click', () => showEventForm());
    document.getElementById('event-search').addEventListener('input', loadEvents);
    document.getElementById('event-status-filter').addEventListener('change', loadEvents);

    loadEvents();
}

async function loadEvents() {
    const search = document.getElementById('event-search')?.value?.toLowerCase() || '';
    const statusFilter = document.getElementById('event-status-filter')?.value || '';

    const { data, error } = await supabase
        .from('v_event_financials')
        .select('*')
        .order('event_date', { ascending: false, nullsFirst: false });

    if (error) { toast(error.message, 'error'); return; }

    let rows = data || [];
    if (search) rows = rows.filter(r => r.name.toLowerCase().includes(search) || (r.location || '').toLowerCase().includes(search));
    if (statusFilter) rows = rows.filter(r => r.status === statusFilter);

    const container = document.getElementById('events-container');
    if (!container) return;

    if (rows.length === 0) {
        container.innerHTML = emptyState('No events found. Create your first event to get started.', 'calendar');
        return;
    }

    container.innerHTML = `
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            ${rows.map(ev => {
                const profitColor = ev.profit > 0 ? 'text-green-700' : ev.profit < 0 ? 'text-red-600' : 'text-gray-600';
                const dateStr = ev.event_date ? new Date(ev.event_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'No date';
                return `
                <div class="bg-white rounded-xl border border-gray-200 overflow-hidden hover:shadow-md transition-shadow cursor-pointer" data-view="${ev.event_id}">
                    <div class="px-5 py-4 border-b border-gray-100">
                        <div class="flex items-start justify-between">
                            <div class="min-w-0 flex-1">
                                <h3 class="font-semibold text-gray-900 truncate">${esc(ev.name)}</h3>
                                <div class="flex items-center gap-2 mt-1">
                                    <span class="text-xs text-gray-500">${dateStr}</span>
                                    ${ev.location ? `<span class="text-xs text-gray-400">· ${esc(ev.location)}</span>` : ''}
                                </div>
                            </div>
                            <span class="inline-block px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLES[ev.status] || STATUS_STYLES.draft}">${ev.status}</span>
                        </div>
                    </div>
                    <div class="px-5 py-3">
                        <div class="grid grid-cols-3 gap-2 text-center">
                            <div>
                                <p class="text-xs text-gray-500">Costs</p>
                                <p class="text-sm font-semibold text-gray-900">${fmt(Number(ev.total_cogs) + Number(ev.total_expenses))}</p>
                            </div>
                            <div>
                                <p class="text-xs text-gray-500">Per Person</p>
                                <p class="text-sm font-semibold ${profitColor}">${fmt(ev.profit)}</p>
                            </div>
                            <div>
                                <p class="text-xs text-gray-500">Flat Rate</p>
                                <p class="text-sm font-semibold ${Number(ev.flat_rate_profit) > 0 ? 'text-green-700' : Number(ev.flat_rate_profit) < 0 ? 'text-red-600' : 'text-gray-600'}">${fmt(ev.flat_rate_profit)}</p>
                            </div>
                        </div>
                        ${Number(ev.profit) !== Number(ev.flat_rate_profit) ? `
                        <div class="mt-2 text-center">
                            <span class="inline-block px-2 py-0.5 rounded-full text-xs font-medium ${Number(ev.flat_rate_profit) > Number(ev.profit) ? 'bg-indigo-100 text-indigo-700' : 'bg-brand-100 text-brand-700'}">
                                ${Number(ev.flat_rate_profit) > Number(ev.profit) ? '✦ Flat rate wins' : '✦ Per person wins'}
                            </span>
                        </div>` : ''}
                    </div>
                    <div class="px-5 py-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
                        <span class="text-xs text-gray-500">${ev.attendees} attendee${ev.attendees !== 1 ? 's' : ''} · ${fmt(ev.charge_per_person)}/pp · ${fmt(ev.flat_rate)} flat</span>
                        <div class="flex gap-1" onclick="event.stopPropagation()">
                            <button data-edit="${ev.event_id}" class="px-2 py-1 text-xs rounded border border-gray-300 text-gray-600 hover:bg-gray-100 transition-colors">Edit</button>
                            <button data-delete="${ev.event_id}" class="px-2 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50 transition-colors">Del</button>
                        </div>
                    </div>
                </div>`;
            }).join('')}
        </div>`;

    // Click card to view detail
    container.querySelectorAll('[data-view]').forEach(card =>
        card.addEventListener('click', () => navigate('#/events/' + card.dataset.view)));
    container.querySelectorAll('[data-edit]').forEach(btn =>
        btn.addEventListener('click', (e) => { e.stopPropagation(); showEventForm(btn.dataset.edit); }));
    container.querySelectorAll('[data-delete]').forEach(btn =>
        btn.addEventListener('click', (e) => { e.stopPropagation(); deleteEvent(btn.dataset.delete); }));
}

// ── Event Form (Add / Edit) ──

async function showEventForm(editId) {
    const [eventResult, pkgResult] = await Promise.all([
        editId ? supabase.from('events').select('*').eq('id', editId).single() : { data: null },
        supabase.from('packages').select('id, name').order('name'),
    ]);

    const ev = eventResult.data;
    const packages = pkgResult.data || [];
    const isEdit = !!ev;

    openModal(isEdit ? 'Edit Event' : 'New Event', `
        <form id="event-form" class="space-y-4">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Event Name</label>
                <input name="name" type="text" required value="${esc(ev?.name || '')}" placeholder="e.g. Farmers Market"
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
            </div>
            <div class="grid grid-cols-2 gap-4">
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Date</label>
                    <input name="event_date" type="date" value="${ev?.event_date || ''}"
                        class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Location</label>
                    <input name="location" type="text" value="${esc(ev?.location || '')}" placeholder="Optional"
                        class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
                </div>
            </div>
            <div class="grid grid-cols-3 gap-4">
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Booth Fee ($)</label>
                    <input name="booth_fee" type="number" step="0.01" min="0" value="${ev?.booth_fee ?? '0'}"
                        class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Charge / Person ($)</label>
                    <input name="charge_per_person" type="number" step="0.01" min="0" value="${ev?.charge_per_person ?? '0'}"
                        class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Flat Rate ($)</label>
                    <input name="flat_rate" type="number" step="0.01" min="0" value="${ev?.flat_rate ?? '0'}"
                        class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none" />
                </div>
            </div>
            <div class="grid grid-cols-2 gap-4">
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Package</label>
                    <select name="package_id"
                        class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none">
                        <option value="">None</option>
                        ${packages.map(p => `<option value="${p.id}" ${ev?.package_id === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Status</label>
                    <select name="status"
                        class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none">
                        <option value="draft" ${ev?.status === 'draft' ? 'selected' : ''}>Draft</option>
                        <option value="confirmed" ${ev?.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
                        <option value="completed" ${ev?.status === 'completed' ? 'selected' : ''}>Completed</option>
                        <option value="cancelled" ${ev?.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                    </select>
                </div>
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea name="notes" rows="2" placeholder="Optional notes"
                    class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none">${esc(ev?.notes || '')}</textarea>
            </div>
            <div class="flex justify-end gap-3 pt-2">
                <button type="button" id="form-cancel" class="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" class="px-4 py-2 text-sm rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-colors">${isEdit ? 'Save Changes' : 'Create Event'}</button>
            </div>
        </form>
    `, { wide: true });

    document.getElementById('form-cancel').addEventListener('click', closeModal);
    document.getElementById('event-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = {
            name: fd.get('name'),
            event_date: fd.get('event_date') || null,
            location: fd.get('location') || null,
            booth_fee: Number(fd.get('booth_fee')),
            charge_per_person: Number(fd.get('charge_per_person')),
            flat_rate: Number(fd.get('flat_rate')),
            package_id: fd.get('package_id') || null,
            status: fd.get('status'),
            notes: fd.get('notes') || null,
        };

        let error;
        if (isEdit) {
            ({ error } = await supabase.from('events').update(payload).eq('id', ev.id));
        } else {
            ({ error } = await supabase.from('events').insert(payload));
        }

        if (error) { toast(error.message, 'error'); return; }
        toast(isEdit ? 'Event updated' : 'Event created', 'success');
        closeModal();
        loadEvents();
    });
}

// ── Delete Event ──

async function deleteEvent(id) {
    const ok = await confirm('Delete this event? All related items and expenses will also be deleted.');
    if (!ok) return;

    const { error } = await supabase.from('events').delete().eq('id', id);
    if (error) { toast(error.message, 'error'); return; }
    toast('Event deleted', 'success');
    loadEvents();
}

// ── HTML escaping ──
function esc(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}
