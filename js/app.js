import { addRoute, startRouter } from './router.js';
import { renderInventory } from './inventory.js';
import { renderPackages } from './packages.js';
import { renderEvents } from './events.js';
import { renderEventDetail } from './event-detail.js';

// ── Register Routes ──

addRoute('/inventory', () => renderInventory());
addRoute('/packages', () => renderPackages());
addRoute('/events', () => renderEvents());
addRoute('/events/:id', (params) => renderEventDetail(params.id));

// Default route
addRoute('/', () => {
    window.location.hash = '#/inventory';
});

// ── Start ──
startRouter();
