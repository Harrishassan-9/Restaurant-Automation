-- =============================================================================
-- Guest table sittings: each table QR is its own sitting.
--
-- A guest's sitting at a table is their confirmed number's orders at that
-- table that are still open (not closed or cancelled). guest_orders now takes
-- the scanned table: with it, only that sitting's open orders come back, so an
-- order from Table 1 never shows at Table 3, and once staff close or cancel the
-- last one the guest starts fresh (the page shows the welcome screen again).
-- Without a table code it behaves exactly as before (code on main calls it with
-- two arguments).
-- =============================================================================

drop function if exists public.guest_orders(text, uuid);

create function public.guest_orders(p_branch_code text, p_diner uuid, p_table_code text default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', o.id, 'number', o.number, 'status', o.status, 'table', t.label,
      'subtotal_minor', o.subtotal_minor, 'service_minor', o.service_minor, 'tax_minor', o.tax_minor,
      'total_minor', o.total_minor, 'invoice_no', o.invoice_no, 'created_at', o.created_at,
      'items', (select jsonb_agg(jsonb_build_object('name', oi.name, 'quantity', oi.quantity, 'line_total_minor', oi.line_total_minor) order by oi.name)
                from public.order_items oi where oi.order_id = o.id))
      order by o.created_at desc), '[]'::jsonb)
  from public.orders o
  join public.branches b on b.id = o.branch_id
  left join public.restaurant_tables t on t.id = o.table_id
  where b.public_code = p_branch_code and o.diner_id = p_diner and o.created_at > now() - interval '12 hours'
    and (
      p_table_code is null
      or (t.public_code = p_table_code and o.status not in ('closed', 'cancelled'))
    );
$$;

revoke all on function public.guest_orders(text, uuid, text) from public, anon, authenticated;
grant execute on function public.guest_orders(text, uuid, text) to service_role;
