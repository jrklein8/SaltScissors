// Hash-based SPA router with parameter support
// Routes: { pattern: string, handler: (params) => void }

const routes = [];
let currentCleanup = null;

export function addRoute(pattern, handler) {
    // Convert '/events/:id' -> regex with named groups
    const paramNames = [];
    const regexStr = pattern.replace(/:([^/]+)/g, (_, name) => {
        paramNames.push(name);
        return '([^/]+)';
    });
    routes.push({
        pattern,
        regex: new RegExp(`^${regexStr}$`),
        paramNames,
        handler,
    });
}

export function navigate(hash) {
    window.location.hash = hash;
}

function resolve() {
    const hash = window.location.hash.slice(1) || '/inventory'; // default page

    // Run cleanup from previous page
    if (currentCleanup) {
        currentCleanup();
        currentCleanup = null;
    }

    for (const route of routes) {
        const match = hash.match(route.regex);
        if (match) {
            const params = {};
            route.paramNames.forEach((name, i) => {
                params[name] = decodeURIComponent(match[i + 1]);
            });
            // Update active nav link
            document.querySelectorAll('.nav-link').forEach(link => {
                const href = link.getAttribute('href')?.slice(1) || '';
                const isActive = hash === href || (href !== '/' && hash.startsWith(href));
                link.classList.toggle('active', isActive);
            });
            const cleanup = route.handler(params);
            if (typeof cleanup === 'function') {
                currentCleanup = cleanup;
            }
            return;
        }
    }

    // 404
    document.getElementById('app').innerHTML = `
        <div class="text-center py-20">
            <h2 class="text-2xl font-bold text-gray-400">Page not found</h2>
            <a href="#/inventory" class="text-brand-600 hover:underline mt-4 inline-block">Go to Inventory</a>
        </div>`;
}

export function startRouter() {
    window.addEventListener('hashchange', resolve);
    resolve();
}
