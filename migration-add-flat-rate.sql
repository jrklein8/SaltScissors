-- ============================================================
-- Migration: Add flat_rate pricing to events
-- Run this in your Supabase SQL Editor
-- ============================================================

-- 1. Add flat_rate column to events table
ALTER TABLE events ADD COLUMN flat_rate numeric(10,2) NOT NULL DEFAULT 0;

-- 2. Drop and recreate v_event_financials view (column order changed)
DROP VIEW IF EXISTS v_event_financials;
CREATE VIEW v_event_financials AS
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
