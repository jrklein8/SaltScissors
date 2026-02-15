import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// ── Configure these with your Supabase project credentials ──
const SUPABASE_URL  = 'https://hxelzbbpgidpgourufdd.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh4ZWx6YmJwZ2lkcGdvdXJ1ZmRkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQ3ODIxMzgsImV4cCI6MjA4MDM1ODEzOH0.EjiEXzXo6KrG2w1LVzjCQUEmG6ccBo_7hvUaB4e83C8';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON);
