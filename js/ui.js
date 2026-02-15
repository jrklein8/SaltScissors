// ── Toast Notifications ──

export function toast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const colors = {
        success: 'bg-green-600',
        error:   'bg-red-600',
        warning: 'bg-yellow-500',
        info:    'bg-blue-600',
    };
    const el = document.createElement('div');
    el.className = `pointer-events-auto px-4 py-3 rounded-lg text-white text-sm shadow-lg toast-enter ${colors[type] || colors.info}`;
    el.textContent = message;
    container.appendChild(el);

    setTimeout(() => {
        el.classList.remove('toast-enter');
        el.classList.add('toast-exit');
        el.addEventListener('animationend', () => el.remove());
    }, 3000);
}

// ── Modal Dialog ──

export function openModal(title, contentHtml, { wide = false } = {}) {
    closeModal();
    const container = document.getElementById('modal-container');
    const widthClass = wide ? 'sm:max-w-2xl' : 'sm:max-w-lg';
    container.innerHTML = `
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop" id="modal-overlay">
            <div class="bg-white rounded-xl shadow-2xl w-full ${widthClass} max-h-[90vh] overflow-y-auto" id="modal-content">
                <div class="flex items-center justify-between px-6 py-4 border-b border-gray-200">
                    <h3 class="text-lg font-semibold text-gray-900">${title}</h3>
                    <button id="modal-close-btn" class="text-gray-400 hover:text-gray-600 transition-colors">
                        <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>
                <div class="px-6 py-4">
                    ${contentHtml}
                </div>
            </div>
        </div>`;

    document.getElementById('modal-close-btn').addEventListener('click', closeModal);
    document.getElementById('modal-overlay').addEventListener('click', (e) => {
        if (e.target.id === 'modal-overlay') closeModal();
    });
    // Trap focus on Escape
    const handler = (e) => { if (e.key === 'Escape') closeModal(); };
    document.addEventListener('keydown', handler);
    container._escHandler = handler;
}

export function closeModal() {
    const container = document.getElementById('modal-container');
    if (container._escHandler) {
        document.removeEventListener('keydown', container._escHandler);
        container._escHandler = null;
    }
    container.innerHTML = '';
}

// ── Confirm Dialog ──

export function confirm(message) {
    return new Promise((resolve) => {
        openModal('Confirm', `
            <p class="text-gray-600 mb-6">${message}</p>
            <div class="flex justify-end gap-3">
                <button id="confirm-no" class="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">
                    Cancel
                </button>
                <button id="confirm-yes" class="px-4 py-2 text-sm rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors">
                    Confirm
                </button>
            </div>
        `);
        document.getElementById('confirm-yes').addEventListener('click', () => { closeModal(); resolve(true); });
        document.getElementById('confirm-no').addEventListener('click', () => { closeModal(); resolve(false); });
    });
}

// ── Utility: Format currency ──
export function fmt(val) {
    const n = Number(val);
    if (isNaN(n)) return '$0.00';
    return '$' + n.toFixed(2);
}

// ── Utility: Format number ──
export function fmtNum(val) {
    const n = Number(val);
    if (isNaN(n)) return '0';
    return n % 1 === 0 ? String(n) : n.toFixed(2);
}

// ── Utility: Category badge colors ──
const categoryColors = {
    charm:     'bg-purple-100 text-purple-700',
    chain:     'bg-blue-100 text-blue-700',
    clasp:     'bg-teal-100 text-teal-700',
    bead:      'bg-pink-100 text-pink-700',
    tool:      'bg-orange-100 text-orange-700',
    packaging: 'bg-yellow-100 text-yellow-700',
    slime:     'bg-green-100 text-green-700',
    hat:       'bg-indigo-100 text-indigo-700',
    other:     'bg-gray-100 text-gray-700',
};

export function categoryBadge(cat) {
    const c = categoryColors[cat?.toLowerCase()] || categoryColors.other;
    return `<span class="inline-block px-2 py-0.5 rounded-full text-xs font-medium ${c}">${cat || 'other'}</span>`;
}

// ── Utility: Empty state ──
export function emptyState(message, icon = 'inbox') {
    const icons = {
        inbox: '<path stroke-linecap="round" stroke-linejoin="round" d="M20 13V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7m16 0v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5m16 0h-2.586a1 1 0 0 0-.707.293l-2.414 2.414a1 1 0 0 1-.707.293h-2.172a1 1 0 0 1-.707-.293l-2.414-2.414A1 1 0 0 0 6.586 13H4" />',
        package: '<path stroke-linecap="round" stroke-linejoin="round" d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25" />',
        calendar: '<path stroke-linecap="round" stroke-linejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" />',
    };
    return `
        <div class="text-center py-16">
            <svg class="w-12 h-12 mx-auto text-gray-300 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                ${icons[icon] || icons.inbox}
            </svg>
            <p class="text-gray-400">${message}</p>
        </div>`;
}
