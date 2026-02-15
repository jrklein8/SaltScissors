-- ============================================================
-- Salt & Scissors Event Tracker - Supabase Schema
-- Run this entire file in your Supabase SQL Editor
-- ============================================================

-- 1. PRODUCTS
CREATE TABLE products (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text NOT NULL,
    category    text NOT NULL DEFAULT 'other',
    unit_cost   numeric(10,2) NOT NULL DEFAULT 0,
    sell_price  numeric(10,2),
    notes       text,
    created_at  timestamptz NOT NULL DEFAULT now()
);

-- 2. INVENTORY TRANSACTIONS (journal-style)
CREATE TABLE inventory_transactions (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id  uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    event_id    uuid,  -- FK added after events table exists
    txn_type    text NOT NULL CHECK (txn_type IN ('purchase', 'use', 'adjustment')),
    qty_delta   numeric(10,2) NOT NULL,
    unit_cost   numeric(10,2),
    note        text,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_inv_txn_product ON inventory_transactions(product_id);
CREATE INDEX idx_inv_txn_event   ON inventory_transactions(event_id);

-- 3. PACKAGES
CREATE TABLE packages (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text NOT NULL,
    description text,
    created_at  timestamptz NOT NULL DEFAULT now()
);

-- 4. PACKAGE ITEMS
CREATE TABLE package_items (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    package_id      uuid NOT NULL REFERENCES packages(id) ON DELETE CASCADE,
    product_id      uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    qty_per_person  numeric(10,2) NOT NULL DEFAULT 1,
    UNIQUE(package_id, product_id)
);

-- 5. EVENTS
CREATE TABLE events (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name              text NOT NULL,
    event_date        date,
    location          text,
    booth_fee         numeric(10,2) NOT NULL DEFAULT 0,
    attendees         integer NOT NULL DEFAULT 0,
    charge_per_person numeric(10,2) NOT NULL DEFAULT 0,
    flat_rate         numeric(10,2) NOT NULL DEFAULT 0,
    package_id        uuid REFERENCES packages(id) ON DELETE SET NULL,
    notes             text,
    status            text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed', 'completed', 'cancelled')),
    created_at        timestamptz NOT NULL DEFAULT now()
);

-- Now add the FK from inventory_transactions to events
ALTER TABLE inventory_transactions
    ADD CONSTRAINT fk_inv_txn_event
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL;

-- 6. EVENT ITEMS (extra items beyond the package)
CREATE TABLE event_items (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id    uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    product_id  uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity    numeric(10,2) NOT NULL DEFAULT 1,
    UNIQUE(event_id, product_id)
);

-- 7. EVENT EXPENSES
CREATE TABLE event_expenses (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id    uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    description text NOT NULL,
    amount      numeric(10,2) NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- VIEWS
-- ============================================================

-- Inventory on hand: product info + summed stock
CREATE OR REPLACE VIEW v_inventory_on_hand AS
SELECT
    p.id,
    p.name,
    p.category,
    p.unit_cost,
    p.sell_price,
    p.notes,
    COALESCE(SUM(t.qty_delta), 0) AS qty_on_hand
FROM products p
LEFT JOIN inventory_transactions t ON t.product_id = p.id
GROUP BY p.id, p.name, p.category, p.unit_cost, p.sell_price, p.notes;

-- Event financials: per-event cost/revenue/profit breakdown
CREATE OR REPLACE VIEW v_event_financials AS
SELECT
    e.id AS event_id,
    e.name,
    e.event_date,
    e.location,
    e.booth_fee,
    e.attendees,
    e.charge_per_person,
    e.flat_rate,
    e.package_id,
    e.status,
    -- Per-person revenue
    (e.attendees * e.charge_per_person) AS revenue,
    -- Flat rate revenue
    e.flat_rate AS flat_rate_revenue,
    -- Package COGS: qty_per_person * attendees * unit_cost for each package item
    COALESCE(pkg_cost.total, 0) AS package_cogs,
    -- Extra items COGS
    COALESCE(extra_cost.total, 0) AS extra_items_cogs,
    -- Total COGS
    COALESCE(pkg_cost.total, 0) + COALESCE(extra_cost.total, 0) AS total_cogs,
    -- Other expenses (not booth fee)
    COALESCE(exp.total, 0) AS other_expenses,
    -- Total expenses = booth_fee + other
    e.booth_fee + COALESCE(exp.total, 0) AS total_expenses,
    -- Per-person profit = revenue - total_cogs - total_expenses
    (e.attendees * e.charge_per_person)
        - COALESCE(pkg_cost.total, 0)
        - COALESCE(extra_cost.total, 0)
        - e.booth_fee
        - COALESCE(exp.total, 0) AS profit,
    -- Flat rate profit = flat_rate - total_cogs - total_expenses
    e.flat_rate
        - COALESCE(pkg_cost.total, 0)
        - COALESCE(extra_cost.total, 0)
        - e.booth_fee
        - COALESCE(exp.total, 0) AS flat_rate_profit
FROM events e
LEFT JOIN LATERAL (
    SELECT SUM(pi.qty_per_person * e.attendees * pr.unit_cost) AS total
    FROM package_items pi
    JOIN products pr ON pr.id = pi.product_id
    WHERE pi.package_id = e.package_id
) pkg_cost ON true
LEFT JOIN LATERAL (
    SELECT SUM(ei.quantity * pr.unit_cost) AS total
    FROM event_items ei
    JOIN products pr ON pr.id = ei.product_id
    WHERE ei.event_id = e.id
) extra_cost ON true
LEFT JOIN LATERAL (
    SELECT SUM(ex.amount) AS total
    FROM event_expenses ex
    WHERE ex.event_id = e.id
) exp ON true;

-- ============================================================
-- RPC FUNCTION: Record attendance (atomic inventory consumption)
-- ============================================================
CREATE OR REPLACE FUNCTION fn_record_attendance(
    p_event_id      uuid,
    p_attendees     integer,
    p_charge        numeric,
    p_allow_negative boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
    v_package_id    uuid;
    v_item          record;
    v_on_hand       numeric;
    v_required      numeric;
    v_shortages     jsonb := '[]'::jsonb;
BEGIN
    -- Get the event's package
    SELECT package_id INTO v_package_id
    FROM events WHERE id = p_event_id;

    IF v_package_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'No package assigned to this event');
    END IF;

    -- Check stock for each package item
    FOR v_item IN
        SELECT pi.product_id, pi.qty_per_person, pr.name, pr.unit_cost
        FROM package_items pi
        JOIN products pr ON pr.id = pi.product_id
        WHERE pi.package_id = v_package_id
    LOOP
        v_required := v_item.qty_per_person * p_attendees;

        SELECT COALESCE(SUM(qty_delta), 0) INTO v_on_hand
        FROM inventory_transactions
        WHERE product_id = v_item.product_id;

        IF v_on_hand < v_required AND NOT p_allow_negative THEN
            v_shortages := v_shortages || jsonb_build_object(
                'product', v_item.name,
                'required', v_required,
                'on_hand', v_on_hand
            );
        END IF;
    END LOOP;

    -- If shortages and not allowing negative, return error
    IF jsonb_array_length(v_shortages) > 0 THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Insufficient inventory',
            'shortages', v_shortages
        );
    END IF;

    -- First, reverse any previous usage transactions for this event
    DELETE FROM inventory_transactions
    WHERE event_id = p_event_id AND txn_type = 'use';

    -- Update event
    UPDATE events
    SET attendees = p_attendees,
        charge_per_person = p_charge
    WHERE id = p_event_id;

    -- Create usage transactions for each package item
    FOR v_item IN
        SELECT pi.product_id, pi.qty_per_person, pr.unit_cost
        FROM package_items pi
        JOIN products pr ON pr.id = pi.product_id
        WHERE pi.package_id = v_package_id
    LOOP
        v_required := v_item.qty_per_person * p_attendees;

        INSERT INTO inventory_transactions (product_id, event_id, txn_type, qty_delta, unit_cost, note)
        VALUES (v_item.product_id, p_event_id, 'use', -v_required, v_item.unit_cost,
                'Auto-consumed for event attendance');
    END LOOP;

    -- Also handle extra event items
    FOR v_item IN
        SELECT ei.product_id, ei.quantity, pr.unit_cost
        FROM event_items ei
        JOIN products pr ON pr.id = ei.product_id
        WHERE ei.event_id = p_event_id
    LOOP
        INSERT INTO inventory_transactions (product_id, event_id, txn_type, qty_delta, unit_cost, note)
        VALUES (v_item.product_id, p_event_id, 'use', -v_item.quantity, v_item.unit_cost,
                'Extra event item consumed');
    END LOOP;

    RETURN jsonb_build_object('success', true);
END;
$$;

-- ============================================================
-- ROW LEVEL SECURITY (open for anon key - no auth required)
-- ============================================================
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE package_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_expenses ENABLE ROW LEVEL SECURITY;

-- Allow full access for anon and authenticated roles
CREATE POLICY "Allow all on products" ON products FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on inventory_transactions" ON inventory_transactions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on packages" ON packages FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on package_items" ON package_items FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on events" ON events FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on event_items" ON event_items FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on event_expenses" ON event_expenses FOR ALL USING (true) WITH CHECK (true);
